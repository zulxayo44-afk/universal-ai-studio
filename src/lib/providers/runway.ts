import "server-only";
import { env } from "@/lib/env";
import { providerFetch } from "./http";
import { ProviderNotConfiguredError, type PollResult } from "./types";

const BASE = "https://api.dev.runwayml.com";
const VERSION = "2024-11-06";

function headers() {
  if (!env.runwayKey) throw new ProviderNotConfiguredError("runway");
  return {
    Authorization: `Bearer ${env.runwayKey}`,
    "X-Runway-Version": VERSION,
    "Content-Type": "application/json",
  };
}

async function start(path: string, body: Record<string, unknown>) {
  // Drop undefined keys so we never send fields a model doesn't accept.
  const clean = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined && v !== ""));
  const res = await providerFetch("runway", `${BASE}${path}`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(clean),
    timeoutMs: 60_000,
  });
  const j = (await res.json()) as { id?: string };
  if (!j.id) throw new Error("Runway did not return a task id");
  return j.id;
}

export const runway = {
  textToImage: (b: { model: string; promptText: string; ratio: string; referenceImages?: { uri: string; tag?: string }[]; seed?: number }) =>
    start("/v1/text_to_image", b),

  textToVideo: (b: { model: string; promptText: string; ratio?: string; duration?: number; seed?: number }) =>
    start("/v1/text_to_video", b),

  imageToVideo: (b: { model: string; promptImage: string; promptText?: string; ratio?: string; duration?: number; seed?: number }) =>
    start("/v1/image_to_video", b),

  videoToVideo: (b: { model: string; videoUri: string; promptText?: string; seed?: number }) =>
    start("/v1/video_to_video", b),

  async getTask(id: string): Promise<PollResult> {
    const res = await providerFetch("runway", `${BASE}/v1/tasks/${encodeURIComponent(id)}`, {
      method: "GET",
      headers: headers(),
      timeoutMs: 30_000,
    });
    const t = (await res.json()) as {
      status: string;
      progress?: number;
      output?: string[];
      failure?: string;
      failureCode?: string;
    };
    switch (t.status) {
      case "SUCCEEDED":
        return { status: "succeeded", urls: t.output ?? [], progress: 1 };
      case "FAILED":
        return { status: "failed", error: [t.failure, t.failureCode && `(${t.failureCode})`].filter(Boolean).join(" ") || "Runway task failed" };
      case "CANCELLED":
        return { status: "cancelled", error: "Task was cancelled" };
      case "RUNNING":
        return { status: "running", progress: typeof t.progress === "number" ? t.progress : undefined };
      default: // PENDING, THROTTLED
        return { status: "pending" };
    }
  },

  async cancelTask(id: string) {
    await providerFetch("runway", `${BASE}/v1/tasks/${encodeURIComponent(id)}`, { method: "DELETE", headers: headers(), timeoutMs: 30_000 });
  },
};

/** Runway reference tags: 3–16 chars, start with a letter, letters/digits/underscore. */
export function runwayTag(name: string, i: number) {
  let t = name.replace(/[^A-Za-z0-9_]/g, "").slice(0, 16);
  if (!/^[A-Za-z]/.test(t)) t = `Char${t}`;
  if (t.length < 3) t = `Char${i + 1}`;
  return t.slice(0, 16);
}
