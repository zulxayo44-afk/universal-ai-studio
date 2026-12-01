"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { api } from "@/lib/client-api";
import { Badge, Spinner } from "@/components/ui";

type U = { id: string; email: string; full_name: string | null; role: string; is_banned: boolean; created_at: string; balance: number; reserved: number; plan: string };

function UserRow({ u, plans }: { u: U; plans: { id: string; name: string }[] }) {
  const router = useRouter();
  const [delta, setDelta] = useState("");
  const [plan, setPlan] = useState(u.plan);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const patch = async (body: Record<string, unknown>) => {
    setBusy(true);
    setMsg(null);
    try { await api("/api/admin/users", { method: "PATCH", json: { userId: u.id, ...body } }); setMsg("✓"); router.refresh(); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <tr className="border-t border-line align-middle">
      <td className="p-3"><p className="text-white">{u.full_name ?? "—"}</p><p className="text-xs text-muted">{u.email}</p></td>
      <td><div className="flex gap-1">{u.role === "admin" && <Badge tone="amber">admin</Badge>}{u.is_banned && <Badge tone="red">banned</Badge>}</div></td>
      <td className="text-white">{u.balance}{u.reserved ? <span className="text-xs text-muted"> ({u.reserved} res.)</span> : null}</td>
      <td>
        <div className="flex gap-1">
          <input className="input w-24 py-1.5" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="+100" inputMode="numeric" />
          <button className="chip" disabled={busy || !Number(delta)} onClick={() => patch({ creditDelta: Math.trunc(Number(delta)), note: "Admin adjustment" }).then(() => setDelta(""))}>Apply</button>
        </div>
      </td>
      <td>
        <div className="flex gap-1">
          <select className="input w-28 py-1.5" value={plan} onChange={(e) => setPlan(e.target.value)}>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <button className="chip" disabled={busy || plan === u.plan} onClick={() => patch({ planId: plan, grantPlanCredits: confirm("Also grant this plan's monthly credits now?") })}>Set</button>
        </div>
      </td>
      <td className="pr-3">
        <div className="flex gap-1">
          <button className="chip" disabled={busy} onClick={() => patch({ role: u.role === "admin" ? "user" : "admin" })}>{u.role === "admin" ? "Demote" : "Make admin"}</button>
          <button className="chip" disabled={busy} onClick={() => patch({ banned: !u.is_banned })}>{u.is_banned ? "Unban" : "Ban"}</button>
          {busy ? <Spinner /> : msg && <span className="self-center text-xs text-muted">{msg}</span>}
        </div>
      </td>
    </tr>
  );
}

export function UsersTable({ users, plans }: { users: U[]; plans: { id: string; name: string }[] }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[900px] text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="p-3">User</th><th>Role</th><th>Credits</th><th>Adjust credits</th><th>Plan</th><th>Actions</th></tr></thead>
        <tbody>{users.map((u) => <UserRow key={u.id} u={u} plans={plans} />)}</tbody>
      </table>
      {users.length === 0 && <p className="p-4 text-sm text-muted">No users found.</p>}
    </div>
  );
}

type P = { id: "gemini" | "runway" | "elevenlabs"; name: string; envVar: string; configured: boolean; enabled: boolean; models: Record<string, string> };

const MODEL_KEYS: Record<P["id"], string[]> = {
  gemini: ["image", "text"],
  runway: ["image", "text_to_video", "image_to_video", "video_to_video"],
  elevenlabs: ["tts", "music"],
};

function ProviderCard({ p }: { p: P }) {
  const [enabled, setEnabled] = useState(p.enabled);
  const [models, setModels] = useState<Record<string, string>>(p.models);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="card space-y-3 p-5">
      <div className="flex items-center gap-2">
        {p.configured ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
        <h3 className="font-semibold text-white">{p.name}</h3>
        <label className="ml-auto flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="accent-violet-500" /> Enabled</label>
      </div>
      <p className="text-xs text-muted">API key: {p.configured ? <span className="text-emerald-300">set via {p.envVar}</span> : <span className="text-red-300">missing — set {p.envVar} on the server</span>}. Keys are never stored in the database.</p>
      {MODEL_KEYS[p.id].map((k) => (
        <div key={k}><span className="label">Default model · {k}</span><input className="input py-1.5" value={models[k] ?? ""} onChange={(e) => setModels({ ...models, [k]: e.target.value })} /></div>
      ))}
      <div className="flex items-center gap-2">
        <button className="btn-primary" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await api("/api/admin/providers", { method: "PATCH", json: { provider: p.id, enabled, models } }); setMsg("Saved."); }
          catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
        }}>{busy && <Spinner />} Save</button>
        {msg && <span className="text-xs text-muted">{msg}</span>}
      </div>
    </div>
  );
}

export function ProvidersPanel({ providers }: { providers: P[] }) {
  return <div className="grid gap-4 lg:grid-cols-3">{providers.map((p) => <ProviderCard key={p.id} p={p} />)}</div>;
}

type R = { operation: string; credits: number; unit: string; description: string | null };

export function PricingPanel({ rules }: { rules: R[] }) {
  const [rows, setRows] = useState(rules);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="card overflow-x-auto p-5">
      <table className="w-full min-w-[600px] text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="pb-2">Operation</th><th>Credits</th><th>Unit</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.operation} className="border-t border-line">
              <td className="py-2"><p className="text-white">{r.operation}</p><p className="text-xs text-muted">{r.description}</p></td>
              <td><input type="number" min={0} className="input w-24 py-1.5" value={r.credits} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, credits: Math.max(0, Math.trunc(Number(e.target.value))) } : x)))} /></td>
              <td>
                <select className="input w-40 py-1.5" value={r.unit} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))}>
                  {["flat", "per_output", "per_second", "per_1k_chars"].map((u) => <option key={u}>{u}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 flex items-center gap-2">
        <button className="btn-primary" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await api("/api/admin/pricing", { method: "PATCH", json: { rules: rows.map(({ operation, credits, unit }) => ({ operation, credits, unit })) } }); setMsg("Pricing saved."); }
          catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
        }}>{busy && <Spinner />} Save pricing</button>
        {msg && <span className="text-xs text-muted">{msg}</span>}
      </div>
    </div>
  );
}
