"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client-api";
import { Spinner } from "@/components/ui";

export function ProfileForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form className="card space-y-4 p-5" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setMsg(null);
      try { await api("/api/profile", { method: "PATCH", json: { full_name: name } }); setMsg("Saved."); router.refresh(); }
      catch (err) { setMsg((err as Error).message); } finally { setBusy(false); }
    }}>
      <div><label className="label" htmlFor="n">Display name</label><input id="n" className="input" value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} /></div>
      {msg && <p className="text-sm text-muted">{msg}</p>}
      <button className="btn-primary" disabled={busy}>{busy && <Spinner />} Save profile</button>
    </form>
  );
}
