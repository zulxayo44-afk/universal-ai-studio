import { z } from "zod";
import { handle, json, HttpError } from "@/lib/http";
import { requireApiAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";

const patch = z.object({
  userId: z.string().uuid(),
  creditDelta: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  note: z.string().max(200).optional(),
  role: z.enum(["user", "admin"]).optional(),
  banned: z.boolean().optional(),
  planId: z.string().max(40).optional(),
  grantPlanCredits: z.boolean().optional(),
});

export const PATCH = handle(async (req: Request) => {
  const admin = await requireApiAdmin();
  const b = patch.parse(await req.json());
  const db = adminClient();
  if (b.userId === admin.id && (b.role === "user" || b.banned)) throw new HttpError(400, "You can't demote or ban yourself.");

  if (b.creditDelta) {
    const { error } = await db.rpc("adjust_credits" as never, {
      p_user: b.userId, p_delta: b.creditDelta, p_kind: "admin_adjustment", p_note: b.note ?? "Admin adjustment", p_actor: admin.id,
    } as never);
    if (error) throw new HttpError(400, error.message);
  }
  if (b.role || b.banned !== undefined) {
    await db.from("profiles").update({ ...(b.role ? { role: b.role } : {}), ...(b.banned !== undefined ? { is_banned: b.banned } : {}) } as never).eq("id", b.userId);
  }
  if (b.planId) {
    const { data: plan } = await db.from("plans").select("id, monthly_credits").eq("id", b.planId).maybeSingle();
    if (!plan) throw new HttpError(404, "Plan not found.");
    const end = new Date(Date.now() + 30 * 86400_000).toISOString();
    await db.from("subscriptions").upsert({ user_id: b.userId, plan_id: b.planId, status: "active", current_period_end: end } as never, { onConflict: "user_id" });
    const p = plan as { monthly_credits: number };
    if (b.grantPlanCredits && p.monthly_credits > 0) {
      await db.rpc("adjust_credits" as never, { p_user: b.userId, p_delta: p.monthly_credits, p_kind: "subscription_grant", p_note: `Plan ${b.planId}`, p_actor: admin.id } as never);
    }
  }
  return json({ ok: true });
});
