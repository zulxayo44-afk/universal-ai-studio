import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { computeCost, type CostInput, type PricingRule } from "@/lib/pricing";

export async function priceFor(operation: string, input: CostInput) {
  const { data } = await adminClient().from("pricing_rules").select("*").eq("operation", operation).maybeSingle();
  if (!data) throw new HttpError(500, `No pricing rule configured for "${operation}".`);
  return computeCost(data as PricingRule, input);
}

export async function allPricing() {
  const { data } = await adminClient().from("pricing_rules").select("*").order("operation");
  return (data ?? []) as (PricingRule & { description: string | null })[];
}
