"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Spinner } from "@/components/ui";

export function SettingsForms() {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) { setMsg("Passwords don't match."); return; }
    setBusy(true);
    setMsg(null);
    const { error } = await createClient().auth.updateUser({ password: pw });
    setMsg(error ? error.message : "Password updated.");
    setBusy(false);
    if (!error) { setPw(""); setPw2(""); }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={change} className="card space-y-4 p-5">
        <h2 className="font-semibold text-white">Change password</h2>
        <input type="password" className="input" placeholder="New password (min 8 chars)" minLength={8} required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <input type="password" className="input" placeholder="Repeat new password" minLength={8} required autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        {msg && <p className="text-sm text-muted">{msg}</p>}
        <button className="btn-primary" disabled={busy}>{busy && <Spinner />} Update password</button>
      </form>
      <div className="card space-y-2 p-5 text-sm">
        <h2 className="font-semibold text-white">AI provider connections</h2>
        <p className="text-muted">Provider API keys are managed on the server by the administrator, never in the browser. See which providers are live on the <Link href="/setup" className="text-violet-300 hover:underline">setup page</Link>.</p>
      </div>
      <div className="card space-y-2 p-5 text-sm">
        <h2 className="font-semibold text-white">Your data</h2>
        <p className="text-muted">Uploads and generated files are stored privately and served through short-lived signed links. Provider output links (e.g. Runway) expire, so every result is copied to your private storage the moment it is ready.</p>
      </div>
    </div>
  );
}
