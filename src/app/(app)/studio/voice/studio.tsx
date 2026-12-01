"use client";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { Mic, Plus, Trash2, Play } from "lucide-react";
import { api, type Gen } from "@/lib/client-api";
import { TTS_LANGUAGES } from "@/lib/catalog";
import type { StudioData } from "@/lib/studio-data";
import { PageHeader, Spinner } from "@/components/ui";
import { ProviderNotice } from "@/components/provider-notice";
import { RecentJobs } from "@/components/recent-jobs";
import { CostTag } from "@/components/cost";
import { useVoices, voiceLabel } from "@/components/use-voices";

type Line = { speaker: string; voiceId: string; text: string };

export function VoiceStudio({ data }: { data: StudioData }) {
  const prov = data.providers.elevenlabs;
  const { voices, error: voiceErr } = useVoices(prov.configured);
  const [mode, setMode] = useState<"tts" | "dialogue">("tts");
  const [gender, setGender] = useState<"all" | "male" | "female">("all");
  const [voiceId, setVoiceId] = useState("");
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<string>(TTS_LANGUAGES[0]);
  const [stability, setStability] = useState(0.5);
  const [lines, setLines] = useState<Line[]>([{ speaker: "A", voiceId: "", text: "" }, { speaker: "B", voiceId: "", text: "" }]);
  const [jobs, setJobs] = useState<Gen[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const filtered = useMemo(() => voices.filter((v) => gender === "all" || v.gender?.toLowerCase() === gender), [voices, gender]);
  const preview = voices.find((v) => v.voice_id === voiceId)?.preview_url;
  const chars = mode === "tts" ? text.length : lines.reduce((n, l) => n + l.text.length, 0);

  const generate = async () => {
    setBusy(true);
    setErr(null);
    try {
      const body = mode === "tts" ? { mode, text, voiceId, stability } : { mode, lines: lines.filter((l) => l.text.trim()), stability };
      const { generation } = await api<{ generation: Gen }>("/api/generate/voice", { method: "POST", json: body });
      setJobs((j) => [generation, ...j]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const voiceSelect = (value: string, onChange: (v: string) => void) => (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose a voice…</option>
      {filtered.map((v) => <option key={v.voice_id} value={v.voice_id}>{voiceLabel(v)}</option>)}
    </select>
  );

  return (
    <div>
      <PageHeader title="Voice Studio" subtitle="Natural voice-overs and multi-character dialogue with ElevenLabs." />
      <ProviderNotice {...prov} />
      <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
        <div className="card h-fit space-y-5 p-5">
          <div className="flex gap-2">
            <button className={clsx("chip flex-1", mode === "tts" && "chip-on")} onClick={() => setMode("tts")}>Text to Speech</button>
            <button className={clsx("chip flex-1", mode === "dialogue" && "chip-on")} onClick={() => setMode("dialogue")}>Dialogue</button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="label">Voice gender</span>
              <select className="input" value={gender} onChange={(e) => setGender(e.target.value as typeof gender)}>
                <option value="all">All</option><option value="male">Male</option><option value="female">Female</option>
              </select>
            </div>
            <div>
              <span className="label">Language</span>
              <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>{TTS_LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select>
            </div>
          </div>
          <p className="-mt-3 text-[11px] text-muted">Multilingual voices speak the language you write in — just type your text in {language}.</p>
          {voiceErr && <p className="text-xs text-red-300">{voiceErr}</p>}

          {mode === "tts" ? (
            <>
              <div>
                <span className="label">Voice</span>
                {voiceSelect(voiceId, setVoiceId)}
                {preview && <button className="mt-2 chip inline-flex items-center gap-1" onClick={() => new Audio(preview).play()}><Play className="h-3 w-3" /> Preview voice</button>}
              </div>
              <div>
                <label className="label" htmlFor="tts">Text ({text.length}/5000)</label>
                <textarea id="tts" rows={7} maxLength={5000} className="input resize-none" value={text} onChange={(e) => setText(e.target.value)} placeholder="Once upon a time, in a village by the mountains…" />
              </div>
              <div>
                <span className="label">Stability · {stability.toFixed(2)}</span>
                <input type="range" min={0} max={1} step={0.05} value={stability} onChange={(e) => setStability(Number(e.target.value))} className="w-full accent-violet-500" />
                <p className="text-[11px] text-muted">Lower = more expressive, higher = more consistent.</p>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              {lines.map((l, i) => (
                <div key={i} className="space-y-2 rounded-xl border border-line p-3">
                  <div className="flex gap-2">
                    <input className="input w-24" value={l.speaker} maxLength={60} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, speaker: e.target.value } : x)))} />
                    <div className="flex-1">{voiceSelect(l.voiceId, (v) => setLines(lines.map((x, j) => (j === i ? { ...x, voiceId: v } : x))))}</div>
                    <button className="chip" onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label="Remove line"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                  <textarea rows={2} className="input resize-none" maxLength={1000} value={l.text} placeholder="Line…" onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                </div>
              ))}
              <button className="chip inline-flex items-center gap-1" onClick={() => setLines([...lines, { speaker: String.fromCharCode(65 + (lines.length % 26)), voiceId: lines[lines.length - 1]?.voiceId ?? "", text: "" }])}>
                <Plus className="h-3 w-3" /> Add line
              </button>
              <p className="text-[11px] text-muted">{chars}/2000 characters · up to 10 voices. Tip: add emotion tags like [laughs] or [whispers].</p>
            </div>
          )}

          {err && <p className="rounded-lg bg-red-500/10 p-2.5 text-sm text-red-300">{err}</p>}
          <button className="btn-primary w-full" disabled={busy || !prov.configured} onClick={generate}>{busy ? <Spinner /> : <Mic className="h-4 w-4" />} Generate audio</button>
          <div className="text-center"><CostTag rule={data.pricing.text_to_speech} chars={chars} /></div>
        </div>
        <RecentJobs kind="audio" extra={jobs} emptyText="Generated audio appears here with a player and MP3 download." />
      </div>
    </div>
  );
}
