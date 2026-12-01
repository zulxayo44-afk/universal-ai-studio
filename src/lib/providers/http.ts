import "server-only";
import { ProviderError, type ProviderId } from "./types";

/** fetch with timeout + provider-aware error messages. Never logs secrets. */
export async function providerFetch(provider: ProviderId, url: string, init: RequestInit & { timeoutMs?: number }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 120_000);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    const msg = (e as Error).name === "AbortError" ? "request timed out" : (e as Error).message;
    throw new ProviderError(provider, `${provider}: network error — ${msg}`, undefined, true);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let detail = "";
    try {
      const text = await res.text();
      try {
        const j = JSON.parse(text);
        detail = j?.error?.message ?? j?.error ?? j?.detail?.message ?? j?.detail ?? j?.message ?? text;
        if (typeof detail !== "string") detail = JSON.stringify(detail);
      } catch {
        detail = text;
      }
    } catch {}
    const retryable = res.status === 429 || res.status >= 500;
    throw new ProviderError(provider, `${provider} error ${res.status}: ${String(detail).slice(0, 500)}`, res.status, retryable);
  }
  return res;
}
