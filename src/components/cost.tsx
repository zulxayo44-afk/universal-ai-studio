"use client";
import { Coins } from "lucide-react";
import { computeCost, type PricingUnit } from "@/lib/pricing";

export function CostTag({ rule, outputs, seconds, chars }: { rule?: { credits: number; unit: string }; outputs?: number; seconds?: number; chars?: number }) {
  if (!rule) return null;
  const cost = computeCost({ credits: rule.credits, unit: rule.unit as PricingUnit }, { outputs, seconds, chars });
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted">
      <Coins className="h-3.5 w-3.5 text-amber-300" /> {cost} credits · charged only on success
    </span>
  );
}
