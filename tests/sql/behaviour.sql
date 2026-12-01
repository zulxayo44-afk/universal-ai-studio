\set ON_ERROR_STOP 1
-- Two users sign up
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', '{"full_name":"Alice"}'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com', '{}');

select 'signup bonus' as check, (select balance from credit_accounts where user_id='11111111-1111-1111-1111-111111111111') = 50 as ok;
select 'free plan' as check, (select plan_id from subscriptions where user_id='22222222-2222-2222-2222-222222222222') = 'free' as ok;
select 'profile name' as check, (select full_name from profiles where id='22222222-2222-2222-2222-222222222222') = 'bob' as ok;

-- Reserve → capture
insert into generations (id, user_id, kind, operation, provider) values ('a0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','image','text_to_image','gemini');
select 'reserve 20' as check, reserve_credits('a0000000-0000-0000-0000-000000000001', 20) as ok;
select 'reserve is idempotent' as check, reserve_credits('a0000000-0000-0000-0000-000000000001', 20) and (select reserved from credit_accounts where user_id='11111111-1111-1111-1111-111111111111') = 20 as ok;
select 'capture' as check, settle_credits('a0000000-0000-0000-0000-000000000001', true) = 'captured' as ok;
select 'capture twice is no-op' as check, settle_credits('a0000000-0000-0000-0000-000000000001', true) = 'captured'
   and (select balance from credit_accounts where user_id='11111111-1111-1111-1111-111111111111') = 30
   and (select reserved from credit_accounts where user_id='11111111-1111-1111-1111-111111111111') = 0 as ok;

-- Reserve → failure releases
insert into generations (id, user_id, kind, operation, provider) values ('a0000000-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','video','text_to_video','runway');
select 'reserve 30' as check, reserve_credits('a0000000-0000-0000-0000-000000000002', 30) as ok;
insert into generations (id, user_id, kind, operation, provider) values ('a0000000-0000-0000-0000-000000000003','11111111-1111-1111-1111-111111111111','image','text_to_image','gemini');
select 'cannot over-reserve while another job holds credits' as check, reserve_credits('a0000000-0000-0000-0000-000000000003', 1) = false as ok;
select 'release on failure' as check, settle_credits('a0000000-0000-0000-0000-000000000002', false) = 'released'
   and (select balance from credit_accounts where user_id='11111111-1111-1111-1111-111111111111') = 30 as ok;

-- Partial capture (2 of 4 images)
insert into generations (id, user_id, kind, operation, provider) values ('a0000000-0000-0000-0000-000000000004','11111111-1111-1111-1111-111111111111','image','text_to_image','gemini');
select reserve_credits('a0000000-0000-0000-0000-000000000004', 16);
select 'partial capture' as check, settle_credits('a0000000-0000-0000-0000-000000000004', true, 8) = 'captured' as ok;
select 'partial capture charges 8' as check, (select balance from credit_accounts where user_id='11111111-1111-1111-1111-111111111111') = 22
   and (select reserved from credit_accounts where user_id='11111111-1111-1111-1111-111111111111') = 0
   and (select cost_credits from generations where id='a0000000-0000-0000-0000-000000000004') = 8 as ok;
select 'ledger matches balance' as check, (select balance_after from credit_transactions where user_id='11111111-1111-1111-1111-111111111111' order by created_at desc, amount limit 1) = 22
   and (select sum(amount) from credit_transactions where user_id='11111111-1111-1111-1111-111111111111') = 22 as ok;

-- Admin adjust can't go negative
select 'adjust +100' as check, adjust_credits('22222222-2222-2222-2222-222222222222', 100, 'admin_adjustment', 'test', null) = 150 as ok;
do $$ begin
  perform adjust_credits('22222222-2222-2222-2222-222222222222', -1000, 'admin_adjustment', 'test', null);
  raise exception 'should have failed';
exception when others then
  if sqlerrm = 'should have failed' then raise; end if;
end $$;
select 'negative adjust rejected' as check, (select balance from credit_accounts where user_id='22222222-2222-2222-2222-222222222222') = 150 as ok;

-- ---------- RLS as an authenticated end user (Bob) ----------
insert into characters (user_id, name) values ('11111111-1111-1111-1111-111111111111', 'Alice secret char');
set role authenticated;
set request.jwt.sub = '22222222-2222-2222-2222-222222222222';
select 'bob sees only own credits' as check, (select count(*) from credit_accounts) = 1 as ok;
select 'bob cannot see alice generations' as check, (select count(*) from generations) = 0 as ok;
select 'bob cannot see alice characters' as check, (select count(*) from characters) = 0 as ok;
select 'bob cannot read provider settings' as check, (select count(*) from provider_settings) = 0 as ok;
select 'bob cannot read error logs' as check, (select count(*) from error_logs) = 0 as ok;
select 'bob can read pricing' as check, (select count(*) from pricing_rules) > 0 as ok;
update credit_accounts set balance = 999999;
select 'bob cannot edit own balance' as check, (select balance from credit_accounts) = 150 as ok;
update profiles set role = 'admin';
select 'bob cannot make himself admin' as check, (select role from profiles where id = '22222222-2222-2222-2222-222222222222') = 'user' as ok;
insert into characters (user_id, name) values ('22222222-2222-2222-2222-222222222222', 'Bob char');
select 'bob can create own character' as check, (select count(*) from characters) = 1 as ok;
do $$ begin
  insert into characters (user_id, name) values ('11111111-1111-1111-1111-111111111111', 'spoof');
  raise exception 'should have failed';
exception when others then
  if sqlerrm = 'should have failed' then raise; end if;
end $$;
select 'bob cannot create character for alice' as check, true as ok;
do $$ begin
  perform adjust_credits('22222222-2222-2222-2222-222222222222', 1000, 'admin_adjustment', 'hack', null);
  raise exception 'should have failed';
exception when insufficient_privilege then null;
end $$;
select 'bob cannot call adjust_credits' as check, true as ok;
do $$ begin
  perform reserve_credits('a0000000-0000-0000-0000-000000000001', 0);
  raise exception 'should have failed';
exception when insufficient_privilege then null;
end $$;
select 'bob cannot call reserve_credits' as check, true as ok;
reset role;
