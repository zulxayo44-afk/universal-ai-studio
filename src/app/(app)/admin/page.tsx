import Link from "next/link";
import clsx from "clsx";
import { requirePageAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { providerSettings, providerStatusList } from "@/lib/providers/registry";
import { allPricing } from "@/lib/pricing-server";
import { PageHeader, Stat } from "@/components/ui";
import { UsersTable, ProvidersPanel, PricingPanel } from "./panels";

export const metadata = { title: "Admin" };

const isoDaysAgo = (n: number) => new Date(Date.now() - n * 86400_000).toISOString();

const TABS = ["overview", "users", "providers", "pricing", "errors"] as const;
type Tab = (typeof TABS)[number];

async function countWhere(table: string) {
  const { count } = await adminClient().from(table).select("*", { count: "exact", head: true });
  return count ?? 0;
}

async function Overview() {
  const db = adminClient();
  const since = isoDaysAgo(30);
  const [users, gensTotal, recent, errors] = await Promise.all([
    countWhere("profiles"),
    countWhere("generations"),
    db.from("generations").select("kind, status, provider, cost_credits, credit_state, created_at").gte("created_at", since).limit(10000),
    db.from("error_logs").select("id", { count: "exact", head: true }).gte("created_at", since),
  ]);
  const rows = (recent.data ?? []) as { kind: string; status: string; provider: string; cost_credits: number; credit_state: string; created_at: string }[];
  const ok = rows.filter((r) => r.status === "succeeded");
  const by = (k: "kind" | "provider") => Object.entries(rows.reduce<Record<string, { total: number; ok: number; credits: number }>>((m, r) => {
    const e = (m[r[k]] ??= { total: 0, ok: 0, credits: 0 });
    e.total++;
    if (r.status === "succeeded") e.ok++;
    if (r.credit_state === "captured") e.credits += r.cost_credits;
    return m;
  }, {}));
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = isoDaysAgo(13 - i).slice(0, 10);
    return { d, n: rows.filter((r) => r.created_at.startsWith(d)).length };
  });
  const max = Math.max(1, ...days.map((x) => x.n));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Registered users" value={users} />
        <Stat label="Total generations" value={gensTotal} />
        <Stat label="Images (30d, ok)" value={ok.filter((r) => r.kind === "image").length} />
        <Stat label="Videos (30d, ok)" value={ok.filter((r) => r.kind === "video").length} />
        <Stat label="Audio (30d, ok)" value={ok.filter((r) => r.kind === "audio").length} />
        <Stat label="Success rate (30d)" value={rows.length ? `${Math.round((ok.length / rows.length) * 100)}%` : "—"} />
        <Stat label="Credits spent (30d)" value={rows.filter((r) => r.credit_state === "captured").reduce((n, r) => n + r.cost_credits, 0)} />
        <Stat label="Errors (30d)" value={errors.count ?? 0} />
      </div>
      <div className="card p-5">
        <h3 className="mb-4 font-semibold text-white">Generations per day (14d)</h3>
        <div className="flex h-36 items-end gap-1.5">
          {days.map((x) => (
            <div key={x.d} className="flex flex-1 flex-col items-center gap-1" title={`${x.d}: ${x.n}`}>
              <span className="text-[10px] text-muted">{x.n || ""}</span>
              <div className="w-full rounded-t bg-gradient-to-t from-accent to-accent-2" style={{ height: `${(x.n / max) * 100}%`, minHeight: x.n ? 4 : 1 }} />
              <span className="text-[9px] text-muted">{x.d.slice(8)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {(["provider", "kind"] as const).map((k) => (
          <div key={k} className="card p-5">
            <h3 className="mb-3 font-semibold text-white">API usage by {k} (30d)</h3>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted"><tr><th className="pb-2">{k}</th><th>Jobs</th><th>Succeeded</th><th>Credits</th></tr></thead>
              <tbody>{by(k).map(([name, v]) => <tr key={name} className="border-t border-line"><td className="py-2 text-white">{name}</td><td>{v.total}</td><td>{v.ok}</td><td>{v.credits}</td></tr>)}</tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}

async function Users({ q }: { q: string }) {
  const db = adminClient();
  let query = db.from("profiles").select("id, email, full_name, role, is_banned, created_at").order("created_at", { ascending: false }).limit(100);
  if (q) query = query.ilike("email", `%${q.replace(/[%_]/g, "")}%`);
  const { data: profiles } = await query;
  const list = (profiles ?? []) as { id: string; email: string; full_name: string | null; role: string; is_banned: boolean; created_at: string }[];
  const ids = list.map((p) => p.id);
  const [credits, subs, plans] = await Promise.all([
    ids.length ? db.from("credit_accounts").select("user_id, balance, reserved").in("user_id", ids) : { data: [] },
    ids.length ? db.from("subscriptions").select("user_id, plan_id").in("user_id", ids) : { data: [] },
    db.from("plans").select("id, name"),
  ]);
  const c = new Map(((credits.data ?? []) as { user_id: string; balance: number; reserved: number }[]).map((x) => [x.user_id, x]));
  const s = new Map(((subs.data ?? []) as { user_id: string; plan_id: string }[]).map((x) => [x.user_id, x.plan_id]));
  const users = list.map((p) => ({ ...p, balance: c.get(p.id)?.balance ?? 0, reserved: c.get(p.id)?.reserved ?? 0, plan: s.get(p.id) ?? "free" }));
  return (
    <div>
      <form className="mb-4 flex gap-2"><input type="hidden" name="tab" value="users" /><input name="q" defaultValue={q} className="input max-w-sm" placeholder="Search by email" /><button className="btn-ghost">Search</button></form>
      <UsersTable users={users} plans={(plans.data ?? []) as { id: string; name: string }[]} />
    </div>
  );
}

async function Errors() {
  const { data } = await adminClient().from("error_logs").select("*").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as { id: string; created_at: string; provider: string | null; route: string | null; message: string; user_id: string | null; generation_id: string | null }[];
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[700px] text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="p-3">Time</th><th>Provider</th><th>Route</th><th>Message</th></tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={4} className="p-4 text-muted">No errors logged. 🎉</td></tr>}
          {rows.map((e) => (
            <tr key={e.id} className="border-t border-line align-top">
              <td className="whitespace-nowrap p-3 text-xs text-muted">{new Date(e.created_at).toLocaleString()}</td>
              <td className="py-3 pr-3 text-white">{e.provider ?? "—"}</td>
              <td className="py-3 pr-3 text-xs text-muted">{e.route ?? "—"}</td>
              <td className="py-3 pr-3 text-red-200">{e.message}<div className="text-[10px] text-muted">user {e.user_id?.slice(0, 8) ?? "—"} · job {e.generation_id?.slice(0, 8) ?? "—"}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  await requirePageAdmin();
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "overview";
  return (
    <div>
      <PageHeader title="Admin Panel" subtitle="Users, credits, subscriptions, providers, pricing and error monitoring." />
      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => <Link key={t} href={`/admin?tab=${t}`} className={clsx("chip capitalize", tab === t && "chip-on")}>{t}</Link>)}
      </div>
      {tab === "overview" && <Overview />}
      {tab === "users" && <Users q={sp.q ?? ""} />}
      {tab === "providers" && <ProvidersPanel providers={providerStatusList(await providerSettings()).map(({ id, name, envVar, configured, enabled, models }) => ({ id, name, envVar, configured, enabled, models }))} />}
      {tab === "pricing" && <PricingPanel rules={await allPricing()} />}
      {tab === "errors" && <Errors />}
    </div>
  );
}
