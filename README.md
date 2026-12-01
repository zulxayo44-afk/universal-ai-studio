# Universal AI Studio

One web platform for AI images, image editing, video, character consistency, voices and complete animated cartoons, built on **Next.js 16 + TypeScript + Tailwind v4 + Supabase**, with real provider adapters for **Google Gemini (Nano Banana)**, **Runway** and **ElevenLabs**.

> **Nothing here is faked.** Each feature works only when its provider key is set on the server. Without a key, the UI says so and links to `/setup`. No mock results are ever shown as AI output.

---

## Quick start

```bash
npm install
cp .env.example .env.local      # fill in the values (see below)
npm run dev                     # http://localhost:3000
```

1. **Create a Supabase project** at https://supabase.com.
2. In the **SQL editor**, run `supabase/migrations/0001_init.sql`. It creates the tables, row-level security, credit functions, default plans and pricing, and a private `media` storage bucket. Running it again is safe.
3. Under **Auth → URL configuration**, add `http://localhost:3000/auth/callback` (and your production URL) as a redirect URL. *Optional:* enable Google sign-in under Auth → Providers.
4. Fill in `.env.local`:

| Variable | Required | What it does |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Auth + database |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ (server only) | Credits, jobs, storage, admin |
| `GEMINI_API_KEY` | for images + scripts | https://aistudio.google.com/apikey |
| `RUNWAYML_API_SECRET` | for video + Gen-4 images | https://dev.runwayml.com |
| `ELEVENLABS_API_KEY` | for voices, dialogue, music | https://elevenlabs.io/app/settings/api-keys |
| `ADMIN_EMAILS` | recommended | Comma-separated. These accounts become admin on first login and get 100,000 owner credits |
| `ALLOWED_EMAILS` | personal use | If set, only these emails can use the site. Also turn off sign-ups in Supabase → Auth |
| `RATE_LIMIT_PER_MINUTE`, `MAX_UPLOAD_MB` | optional | Limits (defaults: 10 per minute, 100 MB) |

5. Sign up, then open **/setup** to see which providers are connected.

## Features

| Area | What's implemented |
|---|---|
| **Pages** | Landing, sign-up/login (email + Google), dashboard, Image/Video/Voice/Cartoon studios, characters, history & library, profile, credits & plan, settings, API setup, admin |
| **Image** | Text→image (Nano Banana or Runway Gen-4 Image), instruction edits, background remove/replace, 1–4 variations, 10 aspect ratios, 1K/2K/4K, reference images, character injection |
| **Video** | Text→video, image→video (Gen-4.5, Gen-4 Turbo, Veo 3.1 Fast), video→video (Aleph 2). Ratio and duration are validated per model. Camera presets, cancel, progress |
| **Characters** | Library with name, auto ID (`CHR-XXXXXXXX`), face, hair, body, clothing, notes, voice, up to 6 reference images, and an "AI reference sheet" generator. Usable in every studio |
| **Voice** | ElevenLabs TTS (male/female filter, 29+ languages via `eleven_multilingual_v2`), multi-speaker dialogue (Text-to-Dialogue API), MP3 download |
| **Cartoon Studio** | Story → Gemini script (JSON) → scenes on a timeline, with characters auto-added to the library → scene image → animation → dialogue audio → music → **ffmpeg MP4 export**. Scenes can be reordered, edited, added and deleted, and processed in batches |
| **Jobs** | Every generation is a row in `generations`. Gemini and ElevenLabs calls run after the response via `after()`. Runway tasks are polled via `/api/jobs/:id` with backoff. Provider outputs are copied into private storage because provider URLs expire. Retry, download, save to library |
| **Credits** | Credits are **reserved** when a job starts (atomic, locked rows) and **captured only on success**, or released on failure. Partial success is charged pro-rata, e.g. 2 of 4 images. Full ledger in `credit_transactions` |
| **Admin** | Users, generations, image/video/audio stats, success rate, credits spent, 14-day chart, usage by provider, credit adjustments, plan assignment, admin/ban, provider enable switch and default models, pricing editor, error log |
| **Security** | Keys only in server env vars. RLS on every table: users can only *read* their rows, and credits, roles and jobs are writable only through server routes. Credit SQL functions can be executed by `service_role` only. Zod validation. Per-user rate limit (across instances, via the DB) plus a concurrent-job cap. Uploads are checked by magic bytes, not file names. Path-ownership checks. Short-lived signed URLs. Security headers |

## Architecture

```
src/
  proxy.ts                    session refresh + optimistic auth redirect (Next 16 "proxy")
  lib/
    providers/                one adapter per provider (gemini.ts, runway.ts, elevenlabs.ts) + registry
    dispatch.ts               validated request → price → reserve credits → run provider
    jobs.ts                   job lifecycle: runSync / runAsync / pollGeneration / settle credits
    media.ts                  ffmpeg: duration probe, movie render (normalize → dialogue → concat → music)
    catalog.ts                model catalog (ratios, durations) shared by UI + server validation
    pricing.ts                pure cost function (shared client/server)
  app/api/…                   generate/{image,video,voice,music}, jobs, uploads, characters, projects, admin
supabase/migrations/0001_init.sql
tests/                        unit, provider-contract (mocked fetch), real-ffmpeg export, SQL behaviour
```

To add a provider, create `lib/providers/<name>.ts`, register it in `providers/types.ts` (`PROVIDERS`) and `registry.ts`, add a `provider_settings` row, and route it in `dispatch.ts`.

## Tests

```bash
npm test          # 19 tests: pricing, validation, upload sniffing, provider request shapes, real ffmpeg export
npm run test:db   # needs local Postgres: runs the migration twice and 27 credit/RLS checks (incl. users attacking each other)
npm run typecheck && npm run lint && npm run build
```

## Deploying

- **Vercel**: works. Long jobs use `after()` and `maxDuration`. Values above 300s need a plan that allows them. Movie export runs ffmpeg (`ffmpeg-static`). For long movies, a Node host (Railway, Render, Fly, a VPS) is more reliable. Set `FFMPEG_PATH` to use a system ffmpeg.
- Set `NEXT_PUBLIC_APP_URL` and add the production `/auth/callback` URL in Supabase.

## Known limits (honest list)

- **Payments are not connected.** Plans and credits are assigned by an admin. Hook Stripe, Payme or Click to `subscriptions.external_ref` + `adjust_credits()` to sell plans.
- **Background removal** returns the subject on a clean white background, not a transparent PNG. Gemini image models don't output alpha.
- **Camera movement** is passed as a camera direction in the prompt. Runway's API has no separate camera parameter for these models.
- **Character consistency** sends reference images to Gemini, uses `@Tag` references for Runway Gen-4 Image, and injects a character sheet into every prompt. For video, the strongest method is to generate a consistent image first, then image→video (the Cartoon Studio does this automatically).
- Model IDs change often. Defaults (`gemini-3.1-flash-image`, `gemini-3.7-flash`, `gen4.5`, `aleph2`, `eleven_multilingual_v2`, `music_v1`) can be changed in **Admin → Providers** without redeploying.
