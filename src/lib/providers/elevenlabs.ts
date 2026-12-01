import "server-only";
import { env } from "@/lib/env";
import { providerFetch } from "./http";
import { ProviderNotConfiguredError, type BinaryOutput } from "./types";

const BASE = "https://api.elevenlabs.io";

function key() {
  if (!env.elevenKey) throw new ProviderNotConfiguredError("elevenlabs");
  return env.elevenKey;
}

export type Voice = { voice_id: string; name: string; gender?: string; accent?: string; age?: string; preview_url?: string; category?: string };

export async function listVoices(): Promise<Voice[]> {
  const res = await providerFetch("elevenlabs", `${BASE}/v1/voices`, { method: "GET", headers: { "xi-api-key": key() }, timeoutMs: 30_000 });
  const j = (await res.json()) as { voices: { voice_id: string; name: string; category?: string; preview_url?: string; labels?: Record<string, string> }[] };
  return j.voices.map((v) => ({
    voice_id: v.voice_id,
    name: v.name,
    category: v.category,
    preview_url: v.preview_url,
    gender: v.labels?.gender,
    accent: v.labels?.accent,
    age: v.labels?.age,
  }));
}

export async function textToSpeech(o: { voiceId: string; text: string; modelId: string; stability: number; similarity: number }): Promise<BinaryOutput> {
  const res = await providerFetch("elevenlabs", `${BASE}/v1/text-to-speech/${encodeURIComponent(o.voiceId)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key(), "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text: o.text,
      model_id: o.modelId,
      voice_settings: { stability: o.stability, similarity_boost: o.similarity },
    }),
    timeoutMs: 120_000,
  });
  return { buffer: Buffer.from(await res.arrayBuffer()), mime: "audio/mpeg" };
}

/** Multi-speaker dialogue in one take (Text to Dialogue API; ≤2,000 chars, ≤10 voices). */
export async function textToDialogue(inputs: { text: string; voice_id: string }[]): Promise<BinaryOutput> {
  const res = await providerFetch("elevenlabs", `${BASE}/v1/text-to-dialogue?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key(), "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ inputs }),
    timeoutMs: 180_000,
  });
  return { buffer: Buffer.from(await res.arrayBuffer()), mime: "audio/mpeg" };
}

export async function composeMusic(o: { prompt: string; seconds: number; modelId: string }): Promise<BinaryOutput> {
  const res = await providerFetch("elevenlabs", `${BASE}/v1/music?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key(), "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ prompt: o.prompt, music_length_ms: o.seconds * 1000, model_id: o.modelId }),
    timeoutMs: 300_000,
  });
  return { buffer: Buffer.from(await res.arrayBuffer()), mime: "audio/mpeg" };
}
