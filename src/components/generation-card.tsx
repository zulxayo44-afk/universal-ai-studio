"use client";
import { useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Bookmark, BookmarkCheck, Download, RotateCcw, XCircle } from "lucide-react";
import { api, type Gen } from "@/lib/client-api";
import { useJob } from "./use-job";
import { Badge, Spinner } from "./ui";

const LABEL: Record<string, string> = {
  text_to_image: "Image", image_edit: "Edit", remove_background: "Remove BG", replace_background: "Replace BG",
  text_to_video: "Text → Video", image_to_video: "Image → Video", video_to_video: "Video → Video",
  text_to_speech: "Voice", dialogue: "Dialogue", music: "Music", script: "Script", export: "Movie export",
};

export function statusBadge(g: Gen) {
  if (g.status === "succeeded") return <Badge tone="green">Done</Badge>;
  if (g.status === "failed") return <Badge tone="red">Failed</Badge>;
  if (g.status === "cancelled") return <Badge tone="amber">Cancelled</Badge>;
  return (
    <Badge tone="violet">
      <Spinner className="h-3 w-3" /> {g.status === "queued" ? "Queued" : "Generating"}
      {typeof g.progress === "number" && g.progress > 0 && g.progress < 1 ? ` ${Math.round(g.progress * 100)}%` : ""}
    </Badge>
  );
}

export function GenerationCard({
  initial,
  onUse,
  useLabel = "Use",
  onRetried,
  compact,
}: {
  initial: Gen;
  onUse?: (g: Gen, outputIndex: number) => void;
  useLabel?: string;
  onRetried?: (g: Gen) => void;
  compact?: boolean;
}) {
  const [gen, setGen] = useJob(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!gen) return null;

  const act = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const running = gen.status === "queued" || gen.status === "processing" || gen.status === "finalizing";
  return (
    <div className="card overflow-hidden">
      <div className={clsx("relative bg-black/40", gen.kind === "audio" || gen.kind === "text" ? "" : "aspect-video")}>
        {running && (
          <div className="flex aspect-video flex-col items-center justify-center gap-3 text-sm text-muted">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-accent/30 border-t-accent" />
            <span>{gen.kind === "video" ? "Rendering video — this can take a few minutes" : "Generating…"}</span>
            {typeof gen.progress === "number" && gen.progress > 0 && (
              <div className="h-1.5 w-40 overflow-hidden rounded-full bg-line">
                <div className="h-full bg-gradient-to-r from-accent to-accent-2 transition-all" style={{ width: `${Math.round(gen.progress * 100)}%` }} />
              </div>
            )}
          </div>
        )}
        {gen.status === "failed" && (
          <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-5 text-center text-sm text-red-300">
            <AlertTriangle className="h-6 w-6" />
            <p className="line-clamp-4">{gen.error ?? "Generation failed"}</p>
            <p className="text-xs text-muted">No credits were charged.</p>
          </div>
        )}
        {gen.status === "succeeded" && gen.kind === "image" && (
          <div className={clsx("grid gap-1", gen.outputs.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
            {gen.outputs.map((o, i) => (
              <div key={o.path} className="group relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={o.url ?? ""} alt={gen.prompt ?? "Generated image"} className="h-full w-full object-contain" />
                {onUse && (
                  <button onClick={() => onUse(gen, i)} className="btn-primary absolute bottom-2 right-2 px-3 py-1.5 text-xs opacity-0 transition group-hover:opacity-100">
                    {useLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {gen.status === "succeeded" && gen.kind === "video" && gen.outputs[0] && (
          <video src={gen.outputs[0].url ?? ""} controls playsInline className="h-full w-full object-contain" />
        )}
        {gen.status === "succeeded" && gen.kind === "audio" && gen.outputs[0] && (
          <div className="p-4"><audio src={gen.outputs[0].url ?? ""} controls className="w-full" /></div>
        )}
      </div>

      <div className="space-y-2 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-white">{LABEL[gen.operation] ?? gen.operation}</span>
            {statusBadge(gen)}
          </div>
          <span className="text-[11px] text-muted">
            {gen.status === "succeeded" ? `${gen.cost_credits} cr` : running ? `${gen.cost_credits} cr reserved` : ""}
          </span>
        </div>
        {!compact && gen.prompt && <p className="line-clamp-2 text-xs text-muted">{gen.prompt}</p>}
        {err && <p className="text-xs text-red-300">{err}</p>}
        <div className="flex flex-wrap gap-1.5">
          {gen.status === "succeeded" &&
            gen.outputs.map((o, i) => (
              <a key={o.path} href={o.url ?? "#"} download className="chip inline-flex items-center gap-1" target="_blank" rel="noreferrer">
                <Download className="h-3 w-3" /> {gen.outputs.length > 1 ? `#${i + 1}` : "Download"}
              </a>
            ))}
          {gen.status === "succeeded" && (
            <button
              className={clsx("chip inline-flex items-center gap-1", gen.saved && "chip-on")}
              disabled={!!busy}
              onClick={() => act("save", async () => {
                await api(`/api/jobs/${gen.id}/save`, { method: "POST", json: { saved: !gen.saved } });
                setGen({ ...gen, saved: !gen.saved });
              })}
            >
              {gen.saved ? <BookmarkCheck className="h-3 w-3" /> : <Bookmark className="h-3 w-3" />} {gen.saved ? "Saved" : "Save to library"}
            </button>
          )}
          {(gen.status === "failed" || gen.status === "cancelled") && gen.operation !== "script" && gen.operation !== "export" && (
            <button
              className="chip inline-flex items-center gap-1"
              disabled={!!busy}
              onClick={() => act("retry", async () => {
                const { generation } = await api<{ generation: Gen }>(`/api/jobs/${gen.id}/retry`, { method: "POST" });
                setGen(generation);
                onRetried?.(generation);
              })}
            >
              {busy === "retry" ? <Spinner className="h-3 w-3" /> : <RotateCcw className="h-3 w-3" />} Retry
            </button>
          )}
          {gen.status === "processing" && gen.provider === "runway" && (
            <button
              className="chip inline-flex items-center gap-1"
              disabled={!!busy}
              onClick={() => act("cancel", async () => {
                const { generation } = await api<{ generation: Gen }>(`/api/jobs/${gen.id}/cancel`, { method: "POST" });
                setGen(generation);
              })}
            >
              <XCircle className="h-3 w-3" /> Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
