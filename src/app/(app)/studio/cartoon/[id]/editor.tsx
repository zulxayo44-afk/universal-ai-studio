"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import {
  ArrowLeft, ArrowRight, Clapperboard, Download, Film, ImageIcon, Mic, Music, Plus, Save, Sparkles, Trash2, Wand2,
} from "lucide-react";
import { api, isTerminal, type Gen } from "@/lib/client-api";
import { CAMERA_MOVES } from "@/lib/catalog";
import type { StudioData } from "@/lib/studio-data";
import { Badge, Spinner } from "@/components/ui";
import { ProviderNotice } from "@/components/provider-notice";
import { statusBadge } from "@/components/generation-card";
import { useCharacters } from "@/components/character-picker";
import { useVoices, voiceLabel } from "@/components/use-voices";

type Line = { character: string; line: string; voice_id?: string };
type Scene = {
  id?: string; position: number; title: string | null; description: string | null; camera: string | null; duration_seconds: number;
  dialogue: Line[]; character_ids: string[];
  image_generation_id: string | null; video_generation_id: string | null; audio_generation_id: string | null;
};
type Project = { id: string; title: string; story: string | null; style: string | null; aspect_ratio: string; status: string; music_generation_id: string | null; export_generation_id: string | null };
type Bundle = { project: Project; scenes: Scene[]; generations: Record<string, Gen> };

const newScene = (position: number): Scene => ({
  position, title: `Scene ${position + 1}`, description: "", camera: "static", duration_seconds: 5, dialogue: [], character_ids: [],
  image_generation_id: null, video_generation_id: null, audio_generation_id: null,
});

export function CartoonEditor({ initial, data }: { initial: Bundle; data: StudioData }) {
  const [project, setProject] = useState(initial.project);
  const [scenes, setScenes] = useState<Scene[]>(initial.scenes);
  const [gens, setGens] = useState<Record<string, Gen>>(initial.generations);
  const [sel, setSel] = useState(0);
  const [story, setStory] = useState(initial.project.story ?? "");
  const [maxScenes, setMaxScenes] = useState(6);
  const [musicPrompt, setMusicPrompt] = useState("");
  const [defaultVoice, setDefaultVoice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const characters = useCharacters();
  const { voices } = useVoices(data.providers.elevenlabs.configured);

  const applyBundle = useCallback((b: Bundle) => {
    setProject(b.project);
    setScenes(b.scenes);
    setGens((g) => ({ ...g, ...b.generations }));
    setDirty(false);
  }, []);

  // Poll every pending generation through /api/jobs/:id (that endpoint also advances remote tasks).
  const pendingKey = Object.values(gens).filter((g) => !isTerminal(g.status)).map((g) => g.id).sort().join(",");
  useEffect(() => {
    if (!pendingKey) return;
    const t = setInterval(async () => {
      const ids = pendingKey.split(",");
      const results = await Promise.allSettled(ids.map((id) => api<{ generation: Gen }>(`/api/jobs/${id}`)));
      setGens((g) => {
        const next = { ...g };
        results.forEach((r) => { if (r.status === "fulfilled") next[r.value.generation.id] = r.value.generation; });
        return next;
      });
    }, 4000);
    return () => clearInterval(t);
  }, [pendingKey]);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    setErr(null);
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  const save = async () => {
    const b = await api<Bundle>(`/api/projects/${project.id}/scenes`, { method: "PUT", json: { scenes: scenes.map((s, i) => ({ ...s, position: i })) } });
    applyBundle(b);
    return b;
  };

  const generateScript = () => run("script", async () => {
    if (dirty) await save();
    const b = await api<Bundle>(`/api/projects/${project.id}/script`, { method: "POST", json: { story, maxScenes } });
    applyBundle(b);
    setSel(0);
  });

  /** Run a pipeline step for one scene and attach the new job. */
  const step = async (s: Scene, kind: "image" | "video" | "audio", skipSave = false) => {
    let sceneId = s.id;
    if (!skipSave && (dirty || !sceneId)) {
      const b = await save();
      sceneId = b.scenes[s.position]?.id ?? b.scenes.find((x) => x.position === s.position)?.id;
    }
    const { generation } = await api<{ generation: Gen }>(`/api/projects/${project.id}/animate`, {
      method: "POST", json: { step: kind, sceneId, defaultVoiceId: defaultVoice || undefined },
    });
    setGens((g) => ({ ...g, [generation.id]: generation }));
    const key = kind === "image" ? "image_generation_id" : kind === "video" ? "video_generation_id" : "audio_generation_id";
    setScenes((all) => all.map((x) => (x.id === sceneId ? { ...x, [key]: generation.id } : x)));
  };

  const batch = (kind: "image" | "video" | "audio") => run(`batch-${kind}`, async () => {
    const fresh = await save();
    const errors: string[] = [];
    for (const s of fresh.scenes) {
      const g = (id: string | null) => (id ? gens[id] : undefined);
      if (kind === "image" && g(s.image_generation_id)?.status === "succeeded") continue;
      if (kind === "video" && (g(s.video_generation_id)?.status === "succeeded" || g(s.image_generation_id)?.status !== "succeeded")) continue;
      if (kind === "audio" && (!s.dialogue.length || g(s.audio_generation_id)?.status === "succeeded")) continue;
      try { await step(s, kind, true); } catch (e) { errors.push(`Scene ${s.position + 1}: ${(e as Error).message}`); }
    }
    if (errors.length) throw new Error(errors.join(" · "));
  });

  const music = () => run("music", async () => {
    const { generation } = await api<{ generation: Gen }>(`/api/projects/${project.id}/animate`, { method: "POST", json: { step: "music", musicPrompt: musicPrompt || undefined } });
    setGens((g) => ({ ...g, [generation.id]: generation }));
    setProject((p) => ({ ...p, music_generation_id: generation.id }));
  });

  const exportMovie = () => run("export", async () => {
    if (dirty) await save();
    const { generation } = await api<{ generation: Gen }>(`/api/projects/${project.id}/export`, { method: "POST" });
    setGens((g) => ({ ...g, [generation.id]: generation }));
    setProject((p) => ({ ...p, export_generation_id: generation.id }));
  });

  const update = (i: number, patch: Partial<Scene>) => { setScenes((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s))); setDirty(true); };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= scenes.length) return;
    const next = [...scenes];
    [next[i], next[j]] = [next[j], next[i]];
    setScenes(next.map((s, k) => ({ ...s, position: k })));
    setSel(j);
    setDirty(true);
  };

  const scene = scenes[sel];
  const g = (id: string | null) => (id ? gens[id] : undefined);
  const totalSeconds = scenes.reduce((n, s) => n + s.duration_seconds, 0);
  const animated = scenes.filter((s) => g(s.video_generation_id)?.status === "succeeded").length;
  const exportGen = g(project.export_generation_id);
  const musicGen = g(project.music_generation_id);
  const charName = useMemo(() => Object.fromEntries((characters ?? []).map((c) => [c.id, c.name])), [characters]);
  const missingProviders = (["gemini", "runway", "elevenlabs"] as const).filter((p) => !data.providers[p].configured);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/studio/cartoon" className="chip inline-flex items-center gap-1"><ArrowLeft className="h-3.5 w-3.5" /> Projects</Link>
        <h1 className="text-2xl font-bold text-white">{project.title}</h1>
        <Badge tone="violet">{project.status}</Badge>
        <Badge>{project.aspect_ratio}</Badge>
        <div className="ml-auto flex gap-2">
          <button className="btn-ghost" disabled={!dirty || !!busy} onClick={() => run("save", async () => { await save(); })}>{busy === "save" ? <Spinner /> : <Save className="h-4 w-4" />} {dirty ? "Save timeline" : "Saved"}</button>
        </div>
      </div>
      {missingProviders.map((p) => <ProviderNotice key={p} {...data.providers[p]} />)}
      {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">{err}</p>}

      {/* Step 1: story → script */}
      <section className="card p-5">
        <div className="mb-3 flex items-center gap-2"><Wand2 className="h-4 w-4 text-violet-300" /><h2 className="font-semibold text-white">1 · Story → Script & storyboard</h2></div>
        <textarea rows={5} maxLength={8000} className="input" value={story} onChange={(e) => setStory(e.target.value)} placeholder="A shy little robot living in a lighthouse wants to see the city lights. One stormy night…" />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-xs text-muted">Scenes
            <select className="input ml-2 inline-block w-20 py-1.5" value={maxScenes} onChange={(e) => setMaxScenes(Number(e.target.value))}>{[3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n}>{n}</option>)}</select>
          </label>
          <button className="btn-primary" disabled={!!busy || story.trim().length < 20 || !data.providers.gemini.configured} onClick={generateScript}>
            {busy === "script" ? <Spinner /> : <Sparkles className="h-4 w-4" />} {scenes.length ? "Rewrite script (replaces scenes)" : "Generate script"}
          </button>
          <span className="text-xs text-muted">{data.pricing.script?.credits ?? 0} credits · characters are added to your library automatically</span>
        </div>
      </section>

      {/* Timeline */}
      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Film className="h-4 w-4 text-violet-300" /><h2 className="font-semibold text-white">2 · Timeline</h2>
          <span className="text-xs text-muted">{scenes.length} scenes · {totalSeconds}s · {animated}/{scenes.length} animated</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <button className="chip inline-flex items-center gap-1" disabled={!!busy || !scenes.length} onClick={() => batch("image")}>{busy === "batch-image" ? <Spinner className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />} All images</button>
            <button className="chip inline-flex items-center gap-1" disabled={!!busy || !scenes.length} onClick={() => batch("video")}>{busy === "batch-video" ? <Spinner className="h-3 w-3" /> : <Clapperboard className="h-3 w-3" />} Animate all</button>
            <button className="chip inline-flex items-center gap-1" disabled={!!busy || !scenes.length} onClick={() => batch("audio")}>{busy === "batch-audio" ? <Spinner className="h-3 w-3" /> : <Mic className="h-3 w-3" />} All dialogue</button>
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {scenes.map((s, i) => {
            const img = g(s.image_generation_id);
            const vid = g(s.video_generation_id);
            const thumb = img?.status === "succeeded" ? img.outputs[0]?.url : null;
            return (
              <button key={s.id ?? `new-${i}`} onClick={() => setSel(i)} className={clsx("w-44 shrink-0 overflow-hidden rounded-xl border text-left transition", sel === i ? "border-accent ring-2 ring-accent/30" : "border-line hover:border-accent/50")}>
                <div className="relative aspect-video bg-black/50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-[11px] text-muted">{img && !isTerminal(img.status) ? <Spinner /> : "No image"}</div>}
                  <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 text-[10px] text-white">{i + 1}</span>
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 text-[10px] text-white">{s.duration_seconds}s</span>
                </div>
                <div className="space-y-1 p-2">
                  <p className="truncate text-xs font-medium text-white">{s.title || `Scene ${i + 1}`}</p>
                  <div className="flex gap-1">
                    <span className={clsx("h-1.5 flex-1 rounded", img?.status === "succeeded" ? "bg-emerald-400" : img ? "bg-violet-400" : "bg-line")} title="Image" />
                    <span className={clsx("h-1.5 flex-1 rounded", vid?.status === "succeeded" ? "bg-emerald-400" : vid ? "bg-violet-400" : "bg-line")} title="Video" />
                    <span className={clsx("h-1.5 flex-1 rounded", !s.dialogue.length ? "bg-line/40" : g(s.audio_generation_id)?.status === "succeeded" ? "bg-emerald-400" : s.audio_generation_id ? "bg-violet-400" : "bg-line")} title="Dialogue" />
                  </div>
                </div>
              </button>
            );
          })}
          <button onClick={() => { setScenes([...scenes, newScene(scenes.length)]); setSel(scenes.length); setDirty(true); }} className="grid w-32 shrink-0 place-items-center rounded-xl border border-dashed border-line text-muted hover:border-accent/50 hover:text-white">
            <span className="flex flex-col items-center gap-1 text-xs"><Plus className="h-5 w-5" />Add scene</span>
          </button>
        </div>
      </section>

      {/* Scene editor */}
      {scene && (
        <section className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="card space-y-4 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-white">Scene {sel + 1}</h3>
              <div className="ml-auto flex gap-1.5">
                <button className="chip" onClick={() => move(sel, -1)} disabled={sel === 0} aria-label="Move left"><ArrowLeft className="h-3.5 w-3.5" /></button>
                <button className="chip" onClick={() => move(sel, 1)} disabled={sel === scenes.length - 1} aria-label="Move right"><ArrowRight className="h-3.5 w-3.5" /></button>
                <button className="chip text-red-300" onClick={() => { setScenes(scenes.filter((_, j) => j !== sel).map((s, k) => ({ ...s, position: k }))); setSel(Math.max(0, sel - 1)); setDirty(true); }} aria-label="Delete scene"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_160px_110px]">
              <div><span className="label">Title</span><input className="input" value={scene.title ?? ""} maxLength={200} onChange={(e) => update(sel, { title: e.target.value })} /></div>
              <div><span className="label">Camera</span><select className="input" value={scene.camera ?? "none"} onChange={(e) => update(sel, { camera: e.target.value })}>{CAMERA_MOVES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
              <div><span className="label">Seconds</span><input type="number" min={2} max={10} className="input" value={scene.duration_seconds} onChange={(e) => update(sel, { duration_seconds: Math.min(10, Math.max(2, Number(e.target.value) || 5)) })} /></div>
            </div>
            <div><span className="label">Visual description (image prompt)</span><textarea rows={4} className="input" maxLength={2000} value={scene.description ?? ""} onChange={(e) => update(sel, { description: e.target.value })} /></div>
            <div>
              <span className="label">Characters in scene</span>
              <div className="flex flex-wrap gap-2">
                {(characters ?? []).map((c) => {
                  const on = scene.character_ids.includes(c.id);
                  return <button key={c.id} className={clsx("chip", on && "chip-on")} onClick={() => update(sel, { character_ids: on ? scene.character_ids.filter((x) => x !== c.id) : [...scene.character_ids, c.id].slice(0, 5) })}>{c.name}{!c.reference_urls[0] && " ⚠"}</button>;
                })}
                {characters?.length === 0 && <span className="text-xs text-muted">No characters yet.</span>}
              </div>
              {scene.character_ids.some((id) => !(characters ?? []).find((c) => c.id === id)?.reference_urls[0]) && (
                <p className="mt-1 text-[11px] text-amber-300">⚠ Characters without a reference image are described by text only. Add a reference in <Link href="/characters" className="underline">Characters</Link> for a locked look.</p>
              )}
            </div>
            <div>
              <span className="label">Dialogue</span>
              <div className="space-y-2">
                {scene.dialogue.map((d, k) => (
                  <div key={k} className="flex gap-2">
                    <input className="input w-32" value={d.character} maxLength={80} onChange={(e) => update(sel, { dialogue: scene.dialogue.map((x, j) => (j === k ? { ...x, character: e.target.value } : x)) })} />
                    <input className="input flex-1" value={d.line} maxLength={1000} onChange={(e) => update(sel, { dialogue: scene.dialogue.map((x, j) => (j === k ? { ...x, line: e.target.value } : x)) })} />
                    <select className="input w-40" value={d.voice_id ?? ""} onChange={(e) => update(sel, { dialogue: scene.dialogue.map((x, j) => (j === k ? { ...x, voice_id: e.target.value || undefined } : x)) })}>
                      <option value="">Character voice</option>
                      {voices.map((v) => <option key={v.voice_id} value={v.voice_id}>{voiceLabel(v)}</option>)}
                    </select>
                    <button className="chip" onClick={() => update(sel, { dialogue: scene.dialogue.filter((_, j) => j !== k) })} aria-label="Remove line"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
                <button className="chip inline-flex items-center gap-1" onClick={() => update(sel, { dialogue: [...scene.dialogue, { character: scene.character_ids[0] ? charName[scene.character_ids[0]] ?? "Narrator" : "Narrator", line: "" }] })}><Plus className="h-3 w-3" /> Add line</button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {([
              ["image", "Scene image", ImageIcon, scene.image_generation_id, data.providers.gemini.configured, "text_to_image"],
              ["video", "Animation", Clapperboard, scene.video_generation_id, data.providers.runway.configured, "image_to_video"],
              ["audio", "Dialogue audio", Mic, scene.audio_generation_id, data.providers.elevenlabs.configured, "text_to_speech"],
            ] as const).map(([kind, label, Icon, gid, ok, op]) => {
              const gen = g(gid);
              const blocked = kind === "video" && g(scene.image_generation_id)?.status !== "succeeded";
              const noDialogue = kind === "audio" && !scene.dialogue.length;
              return (
                <div key={kind} className="card overflow-hidden">
                  <div className="flex items-center gap-2 p-3">
                    <Icon className="h-4 w-4 text-violet-300" /><span className="text-sm font-semibold text-white">{label}</span>
                    {gen && statusBadge(gen)}
                    <button className="btn-primary ml-auto px-3 py-1.5 text-xs" disabled={!!busy || !ok || blocked || noDialogue} onClick={() => run(`${kind}-${sel}`, () => step(scene, kind))}>
                      {busy === `${kind}-${sel}` ? <Spinner className="h-3 w-3" /> : null}{gen ? "Regenerate" : "Generate"}
                    </button>
                  </div>
                  {gen?.status === "succeeded" && kind === "image" && gen.outputs[0]?.url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={gen.outputs[0].url} alt="" className="w-full" />
                  )}
                  {gen?.status === "succeeded" && kind === "video" && gen.outputs[0]?.url && <video src={gen.outputs[0].url} controls playsInline className="w-full" />}
                  {gen?.status === "succeeded" && kind === "audio" && gen.outputs[0]?.url && <audio src={gen.outputs[0].url} controls className="w-full px-3 pb-3" />}
                  {gen?.status === "failed" && <p className="px-3 pb-3 text-xs text-red-300">{gen.error}</p>}
                  {gen && !isTerminal(gen.status) && typeof gen.progress === "number" && gen.progress > 0 && (
                    <div className="mx-3 mb-3 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full bg-gradient-to-r from-accent to-accent-2" style={{ width: `${Math.round(gen.progress * 100)}%` }} /></div>
                  )}
                  <p className="px-3 pb-3 text-[11px] text-muted">
                    {blocked ? "Generate the scene image first." : noDialogue ? "No dialogue in this scene." : `${data.pricing[op]?.credits ?? "?"} credits ${data.pricing[op]?.unit === "per_second" ? `× ${scene.duration_seconds}s` : data.pricing[op]?.unit === "per_1k_chars" ? "per 1k chars" : ""}`}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Music + export */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card space-y-3 p-5">
          <div className="flex items-center gap-2"><Music className="h-4 w-4 text-violet-300" /><h2 className="font-semibold text-white">3 · Voices & background music</h2></div>
          <div>
            <span className="label">Default voice (for characters without one)</span>
            <select className="input" value={defaultVoice} onChange={(e) => setDefaultVoice(e.target.value)}>
              <option value="">None</option>
              {voices.map((v) => <option key={v.voice_id} value={v.voice_id}>{voiceLabel(v)}</option>)}
            </select>
          </div>
          <input className="input" maxLength={500} value={musicPrompt} onChange={(e) => setMusicPrompt(e.target.value)} placeholder="Whimsical orchestral score with glockenspiel, gentle and hopeful (leave empty to use the script's suggestion)" />
          <div className="flex items-center gap-3">
            <button className="btn-ghost" disabled={!!busy || !data.providers.elevenlabs.configured || !scenes.length} onClick={music}>{busy === "music" ? <Spinner /> : <Music className="h-4 w-4" />} {musicGen ? "Regenerate music" : "Generate music"}</button>
            {musicGen && statusBadge(musicGen)}
          </div>
          {musicGen?.status === "succeeded" && musicGen.outputs[0]?.url && <audio src={musicGen.outputs[0].url} controls className="w-full" />}
          {musicGen?.status === "failed" && <p className="text-xs text-red-300">{musicGen.error}</p>}
        </div>
        <div className="card space-y-3 p-5">
          <div className="flex items-center gap-2"><Download className="h-4 w-4 text-violet-300" /><h2 className="font-semibold text-white">4 · Export movie</h2></div>
          <p className="text-sm text-muted">Joins every animated scene in timeline order, lays each scene&apos;s dialogue on top and mixes the music underneath. Output: MP4.</p>
          <div className="flex items-center gap-3">
            <button className="btn-primary" disabled={!!busy || animated === 0 || animated < scenes.length || (exportGen && !isTerminal(exportGen.status))} onClick={exportMovie}>
              {busy === "export" ? <Spinner /> : <Film className="h-4 w-4" />} Export MP4
            </button>
            {exportGen && statusBadge(exportGen)}
          </div>
          {animated < scenes.length && <p className="text-xs text-amber-300">{scenes.length - animated} scene(s) still need animation.</p>}
          {exportGen?.status === "succeeded" && exportGen.outputs[0]?.url && (
            <>
              <video src={exportGen.outputs[0].url} controls playsInline className="w-full rounded-xl" />
              <a href={exportGen.outputs[0].url} download className="btn-ghost w-full"><Download className="h-4 w-4" /> Download movie</a>
            </>
          )}
          {exportGen?.status === "failed" && <p className="text-xs text-red-300">{exportGen.error}</p>}
        </div>
      </section>
    </div>
  );
}
