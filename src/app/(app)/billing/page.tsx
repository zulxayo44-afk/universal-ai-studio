import { Check, Coins } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { getAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { allPricing } from "@/lib/pricing-server";
import { PageHeader, Stat, Badge } from "@/components/ui";

export const metadata = { title: "Credits & Plan" };

const UNIT: Record<string, string> = { flat: "each", per_output: "per image", per_second: "per second", per_1k_chars: "per 1,000 chars" };

export default async function Billing() {
  const user = await requirePageUser("/billing");
  const db = adminClient();
  const [acct, plans, tx, pricing] = await Promise.all([
    getAccount(user.id),
    db.from("plans").select("*").eq("is_active", true).order("sort_order"),
    db.from("credit_transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
    allPricing(),
  ]);
  type Plan = { id: string; name: string; monthly_credits: number; price_cents: number; features: string[] };
  type Tx = { id: string; amount: number; balance_after: number; kind: string; note: string | null; created_at: string };

  return (
    <div>
      <PageHeader title="Credits & Plan" subtitle="Credits are reserved when a job starts and charged only if it succeeds." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Available" value={<span className="flex items-center gap-2"><Coins className="h-5 w-5 text-amber-300" />{acct.available.toLocaleString()}</span>} />
        <Stat label="Reserved (running jobs)" value={acct.reserved.toLocaleString()} />
        <Stat label="Current plan" value={acct.planName} hint={acct.periodEnd ? `Renews ${new Date(acct.periodEnd).toLocaleDateString()}` : acct.planStatus} />
      </div>

      <h2 className="mb-3 mt-8 font-semibold text-white">Subscription plans</h2>
      <div className="mb-3 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-200">
        Online checkout is not connected in this build. Plans and credit top-ups are assigned by an administrator from the Admin panel.
        Connect a payment provider (e.g. Stripe, Payme or Click) to enable self-service upgrades.
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {((plans.data ?? []) as Plan[]).map((p) => (
          <div key={p.id} className={`card p-5 ${p.id === acct.planId ? "border-accent" : ""}`}>
            <div className="flex items-center justify-between"><p className="font-semibold text-white">{p.name}</p>{p.id === acct.planId && <Badge tone="violet">Current</Badge>}</div>
            <p className="mt-2 text-3xl font-bold text-white">${(p.price_cents / 100).toFixed(0)}<span className="text-sm font-normal text-muted">/mo</span></p>
            <p className="text-sm text-violet-300">{p.monthly_credits.toLocaleString()} credits</p>
            <ul className="mt-4 space-y-1.5 text-sm text-muted">{p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 text-emerald-400" />{f}</li>)}</ul>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-3 font-semibold text-white">Credit costs</h2>
          <div className="card divide-y divide-line">
            {pricing.map((r) => (
              <div key={r.operation} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="text-white">{r.description ?? r.operation}</span>
                <span className="text-muted">{r.credits} {UNIT[r.unit]}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2 className="mb-3 font-semibold text-white">Recent transactions</h2>
          <div className="card divide-y divide-line">
            {((tx.data ?? []) as Tx[]).length === 0 && <p className="p-4 text-sm text-muted">No transactions yet.</p>}
            {((tx.data ?? []) as Tx[]).map((t) => (
              <div key={t.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div><p className="text-white">{t.note ?? t.kind}</p><p className="text-[11px] text-muted">{new Date(t.created_at).toLocaleString()}</p></div>
                <div className="text-right"><p className={t.amount < 0 ? "text-red-300" : "text-emerald-300"}>{t.amount > 0 ? "+" : ""}{t.amount}</p><p className="text-[11px] text-muted">bal {t.balance_after}</p></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
