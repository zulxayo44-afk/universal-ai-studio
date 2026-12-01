"use client";
import { useState } from "react";
import clsx from "clsx";
import { Sparkles, Plus, X } from "lucide-react";
import { api, type Gen } from "@/lib/client-api";
import { IMAGE_ASPECTS, IMAGE_OPERATIONS, IMAGE_SIZES, RUNWAY_IMAGE_RATIO, type ImageOperation } from "@/lib/catalog";
import type { StudioData } from "@/lib/studio-data";
import { PageHeader, Spinner } from "@/components/ui";
import { ProviderNotice } from "@/components/provider-notice";
import { UploadField, type Uploaded } from "@/components/upload-field";
import { CharacterPicker } from "@/components/character-picker";
import { RecentJobs } from "@/components/recent-jobs";
import { CostTag } from "@/components/cost";

const PLACEHOLDER: Record<ImageOperation, string> = {
  text_to_image: "A cozy treehouse library at golden hour, children's book illustration, warm light…",
  image_edit: "Make it night time with glowing lanterns, keep the people the same",
  remove_background: "Optional: e.g. keep the shadow under the shoes",
  replace_background: "A neon-lit Tokyo street in the rain",
};

export function ImageStudio({ data }: { data: StudioData }) {
  const [op, setOp] = useState<ImageOperation>("text_to_image");
  const [provider, setProvider] = useState<"gemini" | "runway">("gemini");
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState<(typeof IMAGE_ASPECTS)[number]>("1:1");
  const [size, setSize] = useState<(typeof IMAGE_SIZES)[number]>("1K");
  const [count, setCount] = useState(1);
  const [source, setSource] = useState<Uploaded | null>(null);
  const [refs, setRefs] = useState<Uploaded[]>([]);
  const [addingRef, setAddingRef] = useState<Uploaded | null>(null);
  const [chars, setChars] = useState<string[]>([]);
  const [jobs, setJobs] = useState<Gen[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const prov = data.providers[provider];
  const effectiveCount = provider === "runway" ? 1 : count;
  const runwayRatioOk = provider !== "runway" || !!RUNWAY_IMAGE_RATIO[aspect];

  const generate = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { generation } = await api<{ generation: Gen }>("/api/generate/image", {
        method: "POST",
        json: {
          operation: op, provider, prompt, aspectRatio: aspect, imageSize: size, count: effectiveCount,
          sourcePath: op === "text_to_image" ? undefined : source?.path,
          referencePaths: refs.map((r) => r.path), characterIds: chars,
        },
      });
      setJobs((j) => [generation, ...j]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const useAsSource = (g: Gen, i: number) => {
    const o = g.outputs[i];
    if (!o?.url) return;
    setSource({ path: o.path, mime: o.mime, url: o.url });
    if (op === "text_to_image") setOp("image_edit");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div>
      <PageHeader title="Image Studio" subtitle="Generate, edit and transform images with Nano Banana and Runway Gen-4." />
      <ProviderNotice {...prov} />
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <div className="card h-fit space-y-5 p-5 lg:sticky lg:top-20">
          <div className="grid grid-cols-2 gap-2">
            {IMAGE_OPERATIONS.map((o) => (
              <button key={o.id} onClick={() => { setOp(o.id); if (o.id !== "text_to_image") setProvider("gemini"); }} className={clsx("chip text-left", op === o.id && "chip-on")}>
                <span className="block font-semibold">{o.label}</span>
                <span className="block text-[10px] opacity-70">{o.desc}</span>
              </button>
            ))}
          </div>

          {op === "text_to_image" && (
            <div>
              <span className="label">Model</span>
              <div className="flex gap-2">
                <button className={clsx("chip flex-1", provider === "gemini" && "chip-on")} onClick={() => setProvider("gemini")}>Nano Banana</button>
                <button className={clsx("chip flex-1", provider === "runway" && "chip-on")} onClick={() => setProvider("runway")}>Runway Gen-4</button>
              </div>
            </div>
          )}

          {op !== "text_to_image" && <UploadField label="Source image" value={source} onChange={setSource} hint="PNG, JPEG or WebP" />}

          <div>
            <label className="label" htmlFor="prompt">{op === "replace_background" ? "New background" : op === "image_edit" ? "Edit instruction" : "Prompt"}</label>
            <textarea id="prompt" rows={4} className="input resize-none" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={PLACEHOLDER[op]} maxLength={4000} />
          </div>

          {op === "text_to_image" && (
            <>
              <div>
                <span className="label">Aspect ratio</span>
                <div className="flex flex-wrap gap-1.5">
                  {IMAGE_ASPECTS.map((a) => (
                    <button key={a} onClick={() => setAspect(a)} disabled={provider === "runway" && !RUNWAY_IMAGE_RATIO[a]} className={clsx("chip", aspect === a && "chip-on", provider === "runway" && !RUNWAY_IMAGE_RATIO[a] && "opacity-30")}>{a}</button>
                  ))}
                </div>
              </div>
              {provider === "gemini" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="label">Resolution</span>
                    <select className="input" value={size} onChange={(e) => setSize(e.target.value as typeof size)}>{IMAGE_SIZES.map((s) => <option key={s}>{s}</option>)}</select>
                  </div>
                  <div>
                    <span className="label">Variations</span>
                    <select className="input" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select>
                  </div>
                </div>
              )}
            </>
          )}

          {(op === "text_to_image" || op === "image_edit" || op === "replace_background") && (
            <>
              <CharacterPicker value={chars} onChange={setChars} />
              <div>
                <span className="label">Reference images ({refs.length}/4)</span>
                <div className="mb-2 flex flex-wrap gap-2">
                  {refs.map((r) => (
                    <div key={r.path} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={r.url} alt="" className="h-16 w-16 rounded-lg object-cover" />
                      <button onClick={() => setRefs(refs.filter((x) => x.path !== r.path))} className="absolute -right-1 -top-1 rounded-full bg-black p-0.5"><X className="h-3 w-3" /></button>
                    </div>
                  ))}
                </div>
                {refs.length < 4 && (
                  <UploadField label="" value={addingRef} onChange={(u) => { if (u) setRefs([...refs, u]); setAddingRef(null); }} hint="Style or subject references" />
                )}
              </div>
            </>
          )}

          {err && <p className="rounded-lg bg-red-500/10 p-2.5 text-sm text-red-300">{err}</p>}
          {!runwayRatioOk && <p className="text-xs text-amber-300">Runway Gen-4 supports 1:1, 16:9, 9:16, 4:3 and 3:4.</p>}
          <div className="space-y-2">
            <button className="btn-primary w-full" disabled={busy || !prov.configured || !runwayRatioOk} onClick={generate}>
              {busy ? <Spinner /> : op === "text_to_image" ? <Sparkles className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {op === "text_to_image" ? `Generate${effectiveCount > 1 ? ` ${effectiveCount} images` : ""}` : "Apply"}
            </button>
            <div className="text-center"><CostTag rule={data.pricing[op]} outputs={effectiveCount} /></div>
          </div>
        </div>

        <RecentJobs kind="image" extra={jobs} onUse={useAsSource} useLabel="Edit this" emptyText="Write a prompt and press Generate. Results appear here and are saved to your history." />
      </div>
    </div>
  );
}
