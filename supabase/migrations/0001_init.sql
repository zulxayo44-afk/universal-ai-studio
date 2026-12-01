-- =====================================================================
-- UNIVERSAL AI STUDIO — initial schema
-- Run in Supabase SQL editor or with `supabase db push`.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
do $$ begin
  create type user_role as enum ('user', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type generation_status as enum ('queued', 'processing', 'finalizing', 'succeeded', 'failed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type credit_state as enum ('none', 'reserved', 'captured', 'released');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Users (profile mirror of auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  role user_role not null default 'user',
  is_banned boolean not null default false,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Plans & subscriptions
-- ---------------------------------------------------------------------
create table if not exists public.plans (
  id text primary key,
  name text not null,
  monthly_credits integer not null check (monthly_credits >= 0),
  price_cents integer not null default 0,
  currency text not null default 'USD',
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0
);

insert into public.plans (id, name, monthly_credits, price_cents, features, sort_order) values
  ('free',    'Free',    50,    0,     '["50 credits on sign-up","Image generation","Voice generation","Community support"]', 0),
  ('creator', 'Creator', 1000,  1900,  '["1,000 credits / month","All image & video tools","Character library","Cartoon Studio"]', 1),
  ('studio',  'Studio',  5000,  7900,  '["5,000 credits / month","Priority queue","4K image output","Commercial usage"]', 2)
on conflict (id) do nothing;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  plan_id text not null references public.plans(id),
  status text not null default 'active' check (status in ('active','past_due','cancelled','trialing')),
  current_period_end timestamptz,
  external_ref text,              -- payment-provider subscription id when a billing provider is connected
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Credits
-- ---------------------------------------------------------------------
create table if not exists public.credit_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  updated_at timestamptz not null default now(),
  constraint reserved_le_balance check (reserved <= balance)
);

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null,                 -- negative = spend, positive = grant
  balance_after integer not null,
  kind text not null check (kind in ('signup_bonus','generation','refund','admin_adjustment','subscription_grant','purchase')),
  generation_id uuid,
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists credit_tx_user_idx on public.credit_transactions(user_id, created_at desc);

-- ---------------------------------------------------------------------
-- Pricing rules (admin editable)
-- ---------------------------------------------------------------------
create table if not exists public.pricing_rules (
  operation text primary key,
  credits integer not null check (credits >= 0),
  unit text not null default 'flat' check (unit in ('flat','per_output','per_second','per_1k_chars')),
  description text
);

insert into public.pricing_rules (operation, credits, unit, description) values
  ('text_to_image',       4,  'per_output',   'Image generation, per image'),
  ('image_edit',          4,  'per_output',   'Image edit with instructions'),
  ('remove_background',   3,  'per_output',   'Background removal'),
  ('replace_background',  4,  'per_output',   'Background replacement'),
  ('text_to_video',       10, 'per_second',   'Text to video, per second'),
  ('image_to_video',      8,  'per_second',   'Image to video, per second'),
  ('video_to_video',      12, 'per_second',   'Video to video, per second'),
  ('text_to_speech',      2,  'per_1k_chars', 'Voice, per 1,000 characters (min 1 unit)'),
  ('music',               6,  'flat',         'Background music track'),
  ('script',              2,  'flat',         'Story → script generation'),
  ('export',              0,  'flat',         'Final movie export')
on conflict (operation) do nothing;

-- ---------------------------------------------------------------------
-- Provider settings (no secrets here — keys live in server env vars)
-- ---------------------------------------------------------------------
create table if not exists public.provider_settings (
  provider text primary key,
  enabled boolean not null default true,
  models jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.provider_settings (provider, enabled, models) values
  ('gemini',     true, '{"image":"gemini-3.1-flash-image","text":"gemini-3.7-flash"}'),
  ('runway',     true, '{"image":"gen4_image","text_to_video":"gen4.5","image_to_video":"gen4.5","video_to_video":"aleph2"}'),
  ('elevenlabs', true, '{"tts":"eleven_multilingual_v2","music":"music_v1"}')
on conflict (provider) do nothing;

-- ---------------------------------------------------------------------
-- Projects (general + cartoon movies) and scenes
-- ---------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  type text not null default 'cartoon' check (type in ('cartoon','general')),
  story text,
  style text,
  aspect_ratio text default '16:9',
  script jsonb,
  music_generation_id uuid,
  export_generation_id uuid,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_user_idx on public.projects(user_id, updated_at desc);

create table if not exists public.scenes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  position integer not null default 0,
  title text,
  description text,
  camera text,
  duration_seconds integer not null default 5 check (duration_seconds between 2 and 15),
  dialogue jsonb not null default '[]'::jsonb,       -- [{character, line, voice_id}]
  character_ids uuid[] not null default '{}',
  image_generation_id uuid,
  video_generation_id uuid,
  audio_generation_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists scenes_project_idx on public.scenes(project_id, position);

-- ---------------------------------------------------------------------
-- Characters
-- ---------------------------------------------------------------------
create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null unique default ('CHR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8))),
  name text not null,
  face text,
  hair text,
  clothing text,
  body text,
  extra_notes text,
  voice_id text,
  reference_paths text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists characters_user_idx on public.characters(user_id, created_at desc);

-- ---------------------------------------------------------------------
-- Uploaded files
-- ---------------------------------------------------------------------
create table if not exists public.uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  path text not null unique,
  mime_type text not null,
  size_bytes bigint not null,
  kind text not null check (kind in ('image','video','audio')),
  original_name text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Generations (= async jobs)
-- ---------------------------------------------------------------------
create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  kind text not null check (kind in ('image','video','audio','text')),
  operation text not null,
  provider text not null,
  model text,
  prompt text,
  params jsonb not null default '{}'::jsonb,
  status generation_status not null default 'queued',
  progress numeric,
  provider_task_id text,
  outputs jsonb not null default '[]'::jsonb,       -- [{path, mime, width?, height?}]
  result_text jsonb,                                -- for text jobs (scripts)
  error text,
  cost_credits integer not null default 0,
  credit_state credit_state not null default 'none',
  saved boolean not null default false,
  retry_of uuid references public.generations(id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);
create index if not exists generations_user_idx on public.generations(user_id, created_at desc);
create index if not exists generations_status_idx on public.generations(status) where status in ('queued','processing');

-- ---------------------------------------------------------------------
-- Error monitoring
-- ---------------------------------------------------------------------
create table if not exists public.error_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  generation_id uuid references public.generations(id) on delete set null,
  provider text,
  route text,
  message text not null,
  context jsonb,
  created_at timestamptz not null default now()
);
create index if not exists error_logs_created_idx on public.error_logs(created_at desc);

-- ---------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','subscriptions','projects','scenes','characters','credit_accounts'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$s', t);
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- New user bootstrap: profile + free plan + signup credits
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare bonus integer;
begin
  select monthly_credits into bonus from public.plans where id = 'free';
  bonus := coalesce(bonus, 50);

  insert into public.profiles (id, email, full_name, avatar_url)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.raw_user_meta_data->>'avatar_url')
  on conflict (id) do nothing;

  insert into public.subscriptions (user_id, plan_id, status) values (new.id, 'free', 'active')
  on conflict (user_id) do nothing;

  insert into public.credit_accounts (user_id, balance) values (new.id, bonus)
  on conflict (user_id) do nothing;

  insert into public.credit_transactions (user_id, amount, balance_after, kind, note)
  values (new.id, bonus, bonus, 'signup_bonus', 'Welcome credits');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Credit operations (atomic, server-only)
-- ---------------------------------------------------------------------

-- Reserve credits for a generation. Fails if available (balance - reserved) is insufficient.
create or replace function public.reserve_credits(p_generation uuid, p_amount integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare g record; acct record;
begin
  if p_amount < 0 then raise exception 'negative amount'; end if;
  select * into g from generations where id = p_generation for update;
  if not found then raise exception 'generation not found'; end if;
  if g.credit_state <> 'none' then return true; end if;

  select * into acct from credit_accounts where user_id = g.user_id for update;
  if not found or acct.balance - acct.reserved < p_amount then
    return false;
  end if;

  update credit_accounts set reserved = reserved + p_amount where user_id = g.user_id;
  update generations set cost_credits = p_amount, credit_state = 'reserved' where id = p_generation;
  return true;
end $$;

-- Settle a reservation: capture on success (optionally a smaller actual amount, e.g. 2 of 4
-- requested images succeeded), release on failure. Idempotent.
create or replace function public.settle_credits(p_generation uuid, p_success boolean, p_actual integer default null)
returns text language plpgsql security definer set search_path = public as $$
declare g record; new_balance integer; charge integer;
begin
  select * into g from generations where id = p_generation for update;
  if not found then raise exception 'generation not found'; end if;
  if g.credit_state <> 'reserved' then return g.credit_state::text; end if;

  perform 1 from credit_accounts where user_id = g.user_id for update;

  if p_success then
    charge := least(greatest(coalesce(p_actual, g.cost_credits), 0), g.cost_credits);
    update credit_accounts
      set balance = balance - charge, reserved = greatest(reserved - g.cost_credits, 0)
      where user_id = g.user_id
      returning balance into new_balance;
    insert into credit_transactions (user_id, amount, balance_after, kind, generation_id, note)
      values (g.user_id, -charge, new_balance, 'generation', g.id, g.operation);
    update generations set credit_state = 'captured', cost_credits = charge where id = g.id;
    return 'captured';
  else
    update credit_accounts set reserved = greatest(reserved - g.cost_credits, 0) where user_id = g.user_id;
    update generations set credit_state = 'released' where id = g.id;
    return 'released';
  end if;
end $$;

-- Admin / system credit adjustment (grant or deduct).
create or replace function public.adjust_credits(p_user uuid, p_delta integer, p_kind text, p_note text, p_actor uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare new_balance integer;
begin
  insert into credit_accounts (user_id, balance) values (p_user, 0) on conflict (user_id) do nothing;
  update credit_accounts set balance = balance + p_delta where user_id = p_user
    returning balance into new_balance;
  if new_balance < 0 then raise exception 'balance would become negative'; end if;
  insert into credit_transactions (user_id, amount, balance_after, kind, note, created_by)
    values (p_user, p_delta, new_balance, p_kind, p_note, p_actor);
  return new_balance;
end $$;

-- Only the service role (server) may call credit functions.
revoke all on function public.reserve_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.settle_credits(uuid, boolean, integer) from public, anon, authenticated;
revoke all on function public.adjust_credits(uuid, integer, text, text, uuid) from public, anon, authenticated;
grant execute on function public.reserve_credits(uuid, integer) to service_role;
grant execute on function public.settle_credits(uuid, boolean, integer) to service_role;
grant execute on function public.adjust_credits(uuid, integer, text, text, uuid) to service_role;

-- ---------------------------------------------------------------------
-- Row Level Security
-- Users may READ their own data. All writes that touch credits, generations
-- or roles go through server routes using the service role key.
-- ---------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.plans               enable row level security;
alter table public.subscriptions       enable row level security;
alter table public.credit_accounts     enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.pricing_rules       enable row level security;
alter table public.provider_settings   enable row level security;
alter table public.projects            enable row level security;
alter table public.scenes              enable row level security;
alter table public.characters          enable row level security;
alter table public.uploads             enable row level security;
alter table public.generations         enable row level security;
alter table public.error_logs          enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select using (id = auth.uid() or public.is_admin());

drop policy if exists "plans readable" on public.plans;
create policy "plans readable" on public.plans for select using (true);

drop policy if exists "pricing readable" on public.pricing_rules;
create policy "pricing readable" on public.pricing_rules for select using (true);

drop policy if exists "own subscription read" on public.subscriptions;
create policy "own subscription read" on public.subscriptions for select using (user_id = auth.uid());

drop policy if exists "own credits read" on public.credit_accounts;
create policy "own credits read" on public.credit_accounts for select using (user_id = auth.uid());

drop policy if exists "own credit tx read" on public.credit_transactions;
create policy "own credit tx read" on public.credit_transactions for select using (user_id = auth.uid());

drop policy if exists "own generations read" on public.generations;
create policy "own generations read" on public.generations for select using (user_id = auth.uid());

drop policy if exists "own uploads read" on public.uploads;
create policy "own uploads read" on public.uploads for select using (user_id = auth.uid());

-- Projects / scenes / characters: full CRUD on own rows
do $$
declare t text;
begin
  foreach t in array array['projects','scenes','characters'] loop
    execute format('drop policy if exists "own %1$s all" on public.%1$s', t);
    execute format('create policy "own %1$s all" on public.%1$s for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- provider_settings & error_logs: no client access (service role only).

-- ---------------------------------------------------------------------
-- Storage: private bucket, files under <user_id>/...
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 209715200)
on conflict (id) do nothing;

drop policy if exists "media own read" on storage.objects;
create policy "media own read" on storage.objects for select
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- Explicit privileges (works even if "Grant API access to new tables
-- automatically" was turned off when the project was created).
-- Row Level Security above still decides which rows each user can touch.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.plans, public.pricing_rules to anon;
grant all on all sequences in schema public to service_role, authenticated;
