"use client";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { Clapperboard } from "lucide-react";
import { api, type Gen } from "@/lib/client-api";
import { CAMERA_MOVES, VIDEO_MODELS, type VideoOperation } from "@/lib/catalog";
import type { StudioData } from "@/lib/studio-data";
import { PageHeader, Spinner } from "@/components/ui";
import { ProviderNotice } from "@/components/provider-notice";
import { UploadField, type Uploaded } from "@/components/upload-field";
import { CharacterPicker } from "@/components/character-picker";
import { RecentJobs } from "@/components/recent-jobs";
import { CostTag } from "@/components/cost";

const OPS: { id: VideoOperation; label: string; desc: string }[] = [
  { id: "text_to_video", label: "Text → Video", desc: "Describe a shot" },
  { id: "image_to_video", label: "Image → Video", desc: "Animate a still" },
  { id: "video_to_video", label: "Video → Video", desc: "Restyle / edit a clip" },
];

const ratioLabel = (r: string) => {
  const [w, h] = r.split(":").map(Number);
  return w > h ? `Landscape ${r}` : w < h ? `Portrait ${r}` : `Square ${r}`;
};

export function VideoStudio({ data }: { data: StudioData }) {
  const [op, setOp] = useState<VideoOperation>("text_to_video");
  const models = useMemo(() => VIDEO_MODELS.filter((m) => m.ops.includes(op)), [op]);
  const [modelId, setModelId] = useState(models[0].id);
  const model = models.find((m) => m.id === modelId) ?? models[0];
  const ratios = model.ratios[op] ?? [];
  const [ratioChoice, setRatio] = useState("");
  const ratio = ratios.includes(ratioChoice) ? ratioChoice : (ratios[0] ?? "");
  const [durationChoice, setDuration] = useState(5);
  const duration = !model.durations.length || model.durations.includes(durationChoice) ? durationChoice : model.durations[0];
  const [prompt, setPrompt] = useState("");
  const [camera, setCamera] = useState("none");
  const [source, setSource] = useState<Uploaded | null>(null);
  const [chars, setChars] = useState<string[]>([]);
  const [jobs, setJobs] = useState<Gen[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);


  const prov = data.providers.runway;
  const generate = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { generation } = await api<{ generation: Gen }>("/api/generate/video", {
        method: "POST",
        json: {
          operation: op, model: model.id, prompt, camera,
          ratio: ratios.length ? ratio : undefined,
          duration: model.durations.length ? duration : undefined,
          sourcePath: source?.path, characterIds: chars,
        },
      });
      setJobs((j) => [generation, ...j]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Video Studio" subtitle="Runway Gen-4.5, Veo 3.1 and Aleph — rendered asynchronously, with progress." />
      <ProviderNotice {...prov} />
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <div className="card h-fit space-y-5 p-5 lg:sticky lg:top-20">
          <div className="grid grid-cols-3 gap-2">
            {OPS.map((o) => (
              <button key={o.id} onClick={() => { setOp(o.id); setSource(null); }} className={clsx("chip text-left", op === o.id && "chip-on")}>
                <span className="block font-semibold">{o.label}</span>
                <span className="block text-[10px] opacity-70">{o.desc}</span>
              </button>
            ))}
          </div>

          <div>
            <span className="label">Model</span>
            <select className="input" value={model.id} onChange={(e) => setModelId(e.target.value)}>
              {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            {model.note && <p className="mt-1 text-[11px] text-muted">{model.note}</p>}
          </div>

          {op === "image_to_video" && <UploadField label="Start image" value={source} onChange={setSource} />}
          {op === "video_to_video" && <UploadField label="Source video (≤30s)" accept="video/mp4,video/quicktime,video/webm" value={source} onChange={setSource} hint="MP4, MOV or WebM" />}

          <div>
            <label className="label" htmlFor="vprompt">{op === "video_to_video" ? "Transformation" : "Prompt"}</label>
            <textarea id="vprompt" rows={4} maxLength={1000} className="input resize-none" value={prompt} onChange={(e) => setPrompt(e.target.value)}
              placeholder={op === "video_to_video" ? "Turn it into a claymation scene" : "A red fox runs through fresh snow at dawn, breath visible"} />
          </div>

          {op !== "video_to_video" && (
            <div>
              <span className="label">Camera movement</span>
              <select className="input" value={camera} onChange={(e) => setCamera(e.target.value)}>
                {CAMERA_MOVES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <p className="mt-1 text-[11px] text-muted">Applied as a camera direction in the prompt.</p>
            </div>
          )}

          {ratios.length > 0 && (
            <div>
              <span className="label">Aspect ratio</span>
              <div className="flex flex-wrap gap-1.5">{ratios.map((r) => <button key={r} onClick={() => setRatio(r)} className={clsx("chip", ratio === r && "chip-on")}>{ratioLabel(r)}</button>)}</div>
            </div>
          )}
          {model.durations.length > 0 && (
            <div>
              <span className="label">Duration · {duration}s</span>
              {model.durations.length > 4 ? (
                <input type="range" min={model.durations[0]} max={model.durations[model.durations.length - 1]} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="w-full accent-violet-500" />
              ) : (
                <div className="flex gap-1.5">{model.durations.map((d) => <button key={d} onClick={() => setDuration(d)} className={clsx("chip", duration === d && "chip-on")}>{d}s</button>)}</div>
              )}
            </div>
          )}

          {op === "text_to_video" && <CharacterPicker value={chars} onChange={setChars} />}
          {op === "text_to_video" && chars.length > 0 && <p className="text-[11px] text-muted">Tip: for the strongest consistency, generate the character in Image Studio and use Image → Video.</p>}

          {err && <p className="rounded-lg bg-red-500/10 p-2.5 text-sm text-red-300">{err}</p>}
          <button className="btn-primary w-full" disabled={busy || !prov.configured} onClick={generate}>
            {busy ? <Spinner /> : <Clapperboard className="h-4 w-4" />} Generate video
          </button>
          <div className="text-center">
            {op === "video_to_video" ? <span className="text-xs text-muted">{data.pricing[op]?.credits} credits per second of source video</span> : <CostTag rule={data.pricing[op]} seconds={duration} />}
          </div>
        </div>
        <RecentJobs kind="video" extra={jobs} emptyText="Videos usually take 1–5 minutes. You can leave this page — jobs keep running and appear in History." />
      </div>
    </div>
  );
}
