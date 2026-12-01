export type PricingUnit = "flat" | "per_output" | "per_second" | "per_1k_chars";
export type PricingRule = { operation: string; credits: number; unit: PricingUnit };

export type CostInput = { outputs?: number; seconds?: number; chars?: number };

/** Pure cost calculation — shared by server (authoritative) and client (estimate). */
export function computeCost(rule: Pick<PricingRule, "credits" | "unit">, input: CostInput): number {
  switch (rule.unit) {
    case "flat":
      return rule.credits;
    case "per_output":
      return rule.credits * Math.max(1, Math.floor(input.outputs ?? 1));
    case "per_second":
      return rule.credits * Math.max(1, Math.ceil(input.seconds ?? 1));
    case "per_1k_chars":
      return rule.credits * Math.max(1, Math.ceil((input.chars ?? 0) / 1000));
  }
}
