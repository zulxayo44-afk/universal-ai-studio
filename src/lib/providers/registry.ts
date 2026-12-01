import "server-only";
import { env } from "@/lib/env";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { PROVIDERS, type ProviderId } from "./types";

export function isProviderConfigured(id: ProviderId) {
  return { gemini: !!env.geminiKey, runway: !!env.runwayKey, elevenlabs: !!env.elevenKey }[id];
}

export type ProviderSetting = { provider: ProviderId; enabled: boolean; models: Record<string, string> };

export async function providerSettings(): Promise<Record<ProviderId, ProviderSetting>> {
  const { data } = await adminClient().from("provider_settings").select("provider, enabled, models");
  const map = {} as Record<ProviderId, ProviderSetting>;
  for (const p of PROVIDERS) map[p.id] = { provider: p.id, enabled: true, models: {} };
  for (const row of (data ?? []) as ProviderSetting[]) map[row.provider] = row;
  return map;
}

export function providerStatusList(settings?: Record<ProviderId, ProviderSetting>) {
  return PROVIDERS.map((p) => ({
    ...p,
    configured: isProviderConfigured(p.id),
    enabled: settings ? settings[p.id]?.enabled !== false : true,
    models: settings?.[p.id]?.models ?? {},
  }));
}

/** Throws a clear 503 if a provider is missing its key or disabled by an admin. Returns its model settings. */
export async function requireProvider(id: ProviderId) {
  const info = PROVIDERS.find((p) => p.id === id)!;
  if (!isProviderConfigured(id)) {
    throw new HttpError(503, `${info.name} is not connected. An administrator must set ${info.envVar} on the server.`, "provider_not_configured");
  }
  const s = (await providerSettings())[id];
  if (!s.enabled) throw new HttpError(503, `${info.name} is temporarily disabled by an administrator.`, "provider_disabled");
  return s.models;
}
