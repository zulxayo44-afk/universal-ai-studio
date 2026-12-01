import { z } from "zod";
import { handle, json } from "@/lib/http";
import { requireApiAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";

const schema = z.object({
  provider: z.enum(["gemini", "runway", "elevenlabs"]),
  enabled: z.boolean(),
  models: z.record(z.string().max(40), z.string().trim().max(80)),
});

/** Toggle providers and choose default models. API keys are NOT stored here — they stay in server env vars. */
export const PATCH = handle(async (req: Request) => {
  const admin = await requireApiAdmin();
  const b = schema.parse(await req.json());
  await adminClient().from("provider_settings").upsert({ provider: b.provider, enabled: b.enabled, models: b.models, updated_by: admin.id, updated_at: new Date().toISOString() } as never);
  return json({ ok: true });
});
