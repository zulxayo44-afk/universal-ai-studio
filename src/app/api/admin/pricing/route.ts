import { z } from "zod";
import { handle, json } from "@/lib/http";
import { requireApiAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";

const schema = z.object({
  rules: z.array(z.object({ operation: z.string().max(40), credits: z.number().int().min(0).max(100000), unit: z.enum(["flat", "per_output", "per_second", "per_1k_chars"]) })).max(50),
});

export const PATCH = handle(async (req: Request) => {
  await requireApiAdmin();
  const { rules } = schema.parse(await req.json());
  for (const r of rules) {
    await adminClient().from("pricing_rules").update({ credits: r.credits, unit: r.unit } as never).eq("operation", r.operation);
  }
  return json({ ok: true });
});
