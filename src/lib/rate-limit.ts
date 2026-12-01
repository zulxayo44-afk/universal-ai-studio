import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/http";

const memory = new Map<string, number[]>();

/** In-memory sliding window (per instance) — fast first line of defence. */
export function memoryLimit(key: string, limit: number, windowMs = 60_000) {
  const now = Date.now();
  const hits = (memory.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) return false;
  hits.push(now);
  memory.set(key, hits);
  return true;
}

/**
 * Generation rate limit. Uses the generations table so the limit holds across
 * serverless instances, plus an in-memory guard against bursts.
 */
export async function enforceGenerationRateLimit(userId: string) {
  const limit = env.rateLimitPerMinute;
  if (!memoryLimit(`gen:${userId}`, limit)) {
    throw new HttpError(429, `Rate limit: max ${limit} generations per minute.`, "rate_limited");
  }
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await adminClient()
    .from("generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  if ((count ?? 0) >= limit) {
    throw new HttpError(429, `Rate limit: max ${limit} generations per minute.`, "rate_limited");
  }
  const { count: active } = await adminClient()
    .from("generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("status", ["queued", "processing", "finalizing"]);
  if ((active ?? 0) >= 6) {
    throw new HttpError(429, "Too many generations running. Wait for some to finish.", "too_many_active");
  }
}
