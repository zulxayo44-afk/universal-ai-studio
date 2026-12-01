import "server-only";
import { providerSettings, providerStatusList } from "@/lib/providers/registry";
import { allPricing } from "@/lib/pricing-server";

/** Data every studio page needs: provider status + pricing for cost estimates. */
export async function studioData() {
  const [settings, pricing] = await Promise.all([providerSettings(), allPricing()]);
  const providers = Object.fromEntries(providerStatusList(settings).map((p) => [p.id, { configured: p.configured && p.enabled, name: p.name, envVar: p.envVar }]));
  return { providers, pricing: Object.fromEntries(pricing.map((r) => [r.operation, { credits: r.credits, unit: r.unit }])) };
}
export type StudioData = Awaited<ReturnType<typeof studioData>>;
