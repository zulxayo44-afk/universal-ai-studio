import Link from "next/link";
import { CheckCircle2, XCircle, ExternalLink } from "lucide-react";
import { env, isSupabaseConfigured } from "@/lib/env";
import { PROVIDERS } from "@/lib/providers/types";
import { isProviderConfigured } from "@/lib/providers/registry";
import { Logo } from "@/components/logo";

export const dynamic = "force-dynamic";
export const metadata = { title: "API setup" };

function Row({ ok, label, children }: { ok: boolean; label: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-t border-line py-4 first:border-t-0">
      {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" /> : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />}
      <div className="min-w-0 flex-1">
        <p className="font-medium text-white">{label} <span className={`ml-2 text-xs ${ok ? "text-emerald-300" : "text-red-300"}`}>{ok ? "Connected" : "Not connected"}</span></p>
        {children && <div className="mt-1 text-sm text-muted">{children}</div>}
      </div>
    </div>
  );
}

export default function SetupPage() {
  const supa = isSupabaseConfigured();
  return (
    <div className="glow min-h-screen px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between"><Logo /><Link href={supa ? "/dashboard" : "/"} className="btn-ghost">Back</Link></div>
        <h1 className="text-3xl font-bold text-white">Connect your services</h1>
        <p className="mt-2 text-muted">
          Universal AI Studio never fakes results. Each feature turns on only when its provider key is set on the server.
          Keys are read from environment variables and are never sent to the browser.
        </p>

        <div className="card mt-8 p-6">
          <h2 className="mb-2 font-semibold text-white">1 · Database, auth & storage (required)</h2>
          <Row ok={!!env.supabaseUrl && !!env.supabaseAnonKey} label="Supabase URL + anon key">
            Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> from Supabase → Project Settings → API.
          </Row>
          <Row ok={!!env.serviceRoleKey} label="Supabase service role key">
            Set <code>SUPABASE_SERVICE_ROLE_KEY</code> (server only). Then run <code>supabase/migrations/0001_init.sql</code> in the SQL editor — it creates tables, security policies, credit functions and the private <code>media</code> bucket.
          </Row>
        </div>

        <div className="card mt-5 p-6">
          <h2 className="mb-2 font-semibold text-white">2 · AI providers (each one unlocks features)</h2>
          {PROVIDERS.map((p) => (
            <Row key={p.id} ok={isProviderConfigured(p.id)} label={p.name}>
              <p>Env var: <code>{p.envVar}</code> · Unlocks: {p.features.join(", ")}</p>
              <p className="mt-1 flex flex-wrap gap-3">
                <a className="inline-flex items-center gap-1 text-violet-300 hover:underline" href={p.keyUrl} target="_blank" rel="noreferrer">Get an API key <ExternalLink className="h-3 w-3" /></a>
                <a className="inline-flex items-center gap-1 text-violet-300 hover:underline" href={p.docsUrl} target="_blank" rel="noreferrer">Official docs <ExternalLink className="h-3 w-3" /></a>
              </p>
            </Row>
          ))}
        </div>

        <div className="card mt-5 p-6 text-sm text-muted">
          <h2 className="mb-2 font-semibold text-white">3 · Restart & become admin</h2>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Copy <code>.env.example</code> to <code>.env.local</code> and fill in the values (or add them in your hosting dashboard).</li>
            <li>Add your email to <code>ADMIN_EMAILS</code> — you become admin on first login.</li>
            <li>Restart the server (<code>npm run dev</code> or redeploy). This page updates automatically.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
