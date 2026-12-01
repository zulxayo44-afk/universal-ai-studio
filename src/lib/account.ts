import "server-only";
import { adminClient } from "@/lib/supabase/admin";

export async function getAccount(userId: string) {
  const db = adminClient();
  const [{ data: credits }, { data: sub }] = await Promise.all([
    db.from("credit_accounts").select("balance, reserved").eq("user_id", userId).maybeSingle(),
    db.from("subscriptions").select("plan_id, status, current_period_end, plans(name, monthly_credits)").eq("user_id", userId).maybeSingle(),
  ]);
  const c = (credits ?? { balance: 0, reserved: 0 }) as { balance: number; reserved: number };
  const s = sub as { plan_id: string; status: string; current_period_end: string | null; plans: { name: string; monthly_credits: number } | null } | null;
  return {
    balance: c.balance,
    reserved: c.reserved,
    available: c.balance - c.reserved,
    planId: s?.plan_id ?? "free",
    planName: s?.plans?.name ?? "Free",
    planStatus: s?.status ?? "active",
    periodEnd: s?.current_period_end ?? null,
  };
}
