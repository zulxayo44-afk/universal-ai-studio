import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { requireProvider } from "@/lib/providers/registry";
import { listVoices, type Voice } from "@/lib/providers/elevenlabs";

let cache: { at: number; voices: Voice[] } | null = null;

export const GET = handle(async () => {
  await requireApiUser();
  await requireProvider("elevenlabs");
  if (!cache || Date.now() - cache.at > 10 * 60_000) cache = { at: Date.now(), voices: await listVoices() };
  return json({ voices: cache.voices });
});
