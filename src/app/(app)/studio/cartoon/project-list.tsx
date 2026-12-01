"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Film, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/client-api";
import { Badge, Empty, Spinner } from "@/components/ui";

type P = { id: string; title: string; story: string | null; aspect_ratio: string; status: string; updated_at: string };

export function ProjectList({ initial }: { initial: P[] }) {
  const router = useRouter();
  const [projects, setProjects] = useState(initial);
  const [title, setTitle] = useState("");
  const [aspect, setAspect] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [style, setStyle] = useState("Pixar-style 3D cartoon, vibrant colors, soft lighting");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const { project } = await api<{ project: P }>("/api/projects", { method: "POST", json: { title, aspect_ratio: aspect, style } });
      router.push(`/studio/cartoon/${project.id}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this project and its timeline? Generated media stays in your History.")) return;
    await api(`/api/projects/${id}`, { method: "DELETE" });
    setProjects((p) => p.filter((x) => x.id !== id));
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <form onSubmit={create} className="card h-fit space-y-4 p-5">
        <h2 className="font-semibold text-white">New movie</h2>
        <div><label className="label" htmlFor="t">Title</label><input id="t" className="input" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The Brave Little Lantern" /></div>
        <div>
          <span className="label">Format</span>
          <div className="flex gap-2">{(["16:9", "9:16", "1:1"] as const).map((a) => <button type="button" key={a} onClick={() => setAspect(a)} className={clsx("chip flex-1", aspect === a && "chip-on")}>{a === "16:9" ? "YouTube 16:9" : a === "9:16" ? "Shorts 9:16" : "Square"}</button>)}</div>
        </div>
        <div><label className="label" htmlFor="s">Visual style</label><input id="s" className="input" maxLength={200} value={style} onChange={(e) => setStyle(e.target.value)} /></div>
        {err && <p className="text-sm text-red-300">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner /> : <Plus className="h-4 w-4" />} Create project</button>
      </form>
      <div>
        {projects.length === 0 ? (
          <Empty icon={<Film className="h-8 w-8" />} title="No movies yet">Create a project, paste your story, and the studio will build a scene-by-scene timeline for you.</Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {projects.map((p) => (
              <div key={p.id} className="card group p-5 transition hover:border-accent/50">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/studio/cartoon/${p.id}`} className="font-semibold text-white hover:underline">{p.title}</Link>
                  <button onClick={() => remove(p.id)} className="text-muted hover:text-red-300" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted">{p.story || "No story yet"}</p>
                <div className="mt-3 flex items-center gap-2"><Badge tone="violet">{p.status}</Badge><Badge>{p.aspect_ratio}</Badge><span className="ml-auto text-[11px] text-muted">{new Date(p.updated_at).toLocaleDateString()}</span></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
