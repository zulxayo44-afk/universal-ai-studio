import Link from "next/link";
import { Clapperboard, Film, ImageIcon, Mic, Users, ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { getAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { providerSettings, providerStatusList } from "@/lib/providers/registry";
import { withUrls, publicGeneration, type Generation } from "@/lib/jobs";
import { PageHeader, Stat, Empty } from "@/components/ui";
import { GenerationCard } from "@/components/generation-card";
import type { Gen } from "@/lib/client-api";

export const metadata = { title: "Dashboard" };

const TOOLS = [
  { href: "/studio/image", icon: ImageIcon, title: "Image Studio", text: "Generate, edit, remove backgrounds" },
  { href: "/studio/video", icon: Clapperboard, title: "Video Studio", text: "Text, image & video to video" },
  { href: "/studio/voice", icon: Mic, title: "Voice Studio", text: "Voice-overs & dialogue" },
  { href: "/studio/cartoon", icon: Film, title: "Cartoon Studio", text: "Story to finished movie" },
  { href: "/characters", icon: Users, title: "Characters", text: "Consistent character library" },
];

export default async function Dashboard() {
  const user = await requirePageUser("/dashboard");
  const db = adminClient();
  const [acct, settings, recent, counts] = await Promise.all([
    getAccount(user.id),
    providerSettings(),
    db.from("generations").select("*").eq("user_id", user.id).neq("kind", "text").order("created_at", { ascending: false }).limit(6),
    db.from("generations").select("kind, status").eq("user_id", user.id).eq("status", "succeeded"),
  ]);
  const rows = await withUrls(((recent.data ?? []) as Generation[]).map(publicGeneration) as Generation[]);
  const done = (counts.data ?? []) as { kind: string }[];
  const providers = providerStatusList(settings);

  return (
    <div>
      <PageHeader title={`Hi${user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""} 👋`} subtitle="What are we creating today?" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Available credits" value={acct.available.toLocaleString()} hint={acct.reserved ? `${acct.reserved} reserved for running jobs` : `${acct.planName} plan`} />
        <Stat label="Images" value={done.filter((d) => d.kind === "image").length} />
        <Stat label="Videos" value={done.filter((d) => d.kind === "video").length} />
        <Stat label="Audio" value={done.filter((d) => d.kind === "audio").length} />
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {TOOLS.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="card group p-5 transition hover:border-accent/50">
            <Icon className="h-5 w-5 text-violet-300" />
            <p className="mt-3 font-semibold text-white">{title}</p>
            <p className="text-xs text-muted">{text}</p>
            <ArrowRight className="mt-3 h-4 w-4 text-muted transition group-hover:translate-x-1 group-hover:text-white" />
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-white">Recent generations</h2><Link href="/history" className="text-sm text-violet-300 hover:underline">View all</Link></div>
          {rows.length === 0 ? (
            <Empty title="Nothing generated yet">Open the Image Studio to create your first image.</Empty>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">{rows.map((g) => <GenerationCard key={g.id} initial={g as unknown as Gen} compact />)}</div>
          )}
        </div>
        <div>
          <h2 className="mb-3 font-semibold text-white">AI providers</h2>
          <div className="card divide-y divide-line">
            {providers.map((p) => (
              <div key={p.id} className="flex items-center gap-3 p-4">
                {p.configured && p.enabled ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
                <div className="flex-1">
                  <p className="text-sm font-medium text-white">{p.name}</p>
                  <p className="text-xs text-muted">{!p.configured ? `Needs ${p.envVar}` : !p.enabled ? "Disabled by admin" : "Ready"}</p>
                </div>
              </div>
            ))}
          </div>
          <Link href="/setup" className="mt-3 inline-block text-sm text-violet-300 hover:underline">Setup guide →</Link>
        </div>
      </div>
    </div>
  );
}
