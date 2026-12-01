"use client";
import { useEffect, useState } from "react";
import { Plus, Save, Sparkles, Trash2, UserRound, X } from "lucide-react";
import { api, type Gen } from "@/lib/client-api";
import type { StudioData } from "@/lib/studio-data";
import { PageHeader, Empty, Spinner, Badge } from "@/components/ui";
import { UploadField, type Uploaded } from "@/components/upload-field";
import { GenerationCard } from "@/components/generation-card";
import { useVoices, voiceLabel } from "@/components/use-voices";

type Char = {
  id: string; code: string; name: string; face: string | null; hair: string | null; clothing: string | null; body: string | null;
  extra_notes: string | null; voice_id: string | null; reference_paths: string[]; reference_urls: (string | null)[];
};
type Form = { name: string; face: string; hair: string; clothing: string; body: string; extra_notes: string; voice_id: string; refs: Uploaded[] };
const empty: Form = { name: "", face: "", hair: "", clothing: "", body: "", extra_notes: "", voice_id: "", refs: [] };

export function CharacterLibrary({ data }: { data: StudioData }) {
  const [chars, setChars] = useState<Char[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [adding, setAdding] = useState<Uploaded | null>(null);
  const [refJob, setRefJob] = useState<Gen | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { voices } = useVoices(data.providers.elevenlabs.configured);

  const load = () => api<{ characters: Char[] }>("/api/characters").then((r) => setChars(r.characters));
  useEffect(() => { load(); }, []);

  const open = (c?: Char) => {
    setErr(null);
    setRefJob(null);
    if (!c) { setForm(empty); setEditing("new"); return; }
    setForm({
      name: c.name, face: c.face ?? "", hair: c.hair ?? "", clothing: c.clothing ?? "", body: c.body ?? "", extra_notes: c.extra_notes ?? "",
      voice_id: c.voice_id ?? "", refs: c.reference_paths.map((p, i) => ({ path: p, mime: "image/png", url: c.reference_urls[i] ?? "" })),
    });
    setEditing(c.id);
  };

  const payload = () => ({
    name: form.name, face: form.face, hair: form.hair, clothing: form.clothing, body: form.body, extra_notes: form.extra_notes,
    voice_id: form.voice_id || null, reference_paths: form.refs.map((r) => r.path),
  });

  const save = async () => {
    setBusy("save");
    setErr(null);
    try {
      if (editing === "new") {
        const { character } = await api<{ character: Char }>("/api/characters", { method: "POST", json: payload() });
        setEditing(character.id);
      } else {
        await api(`/api/characters/${editing}`, { method: "PATCH", json: payload() });
      }
      await load();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this character?")) return;
    await api(`/api/characters/${id}`, { method: "DELETE" });
    setEditing(null);
    load();
  };

  const generateRef = async () => {
    setBusy("ref");
    setErr(null);
    try {
      const prompt = `Character reference sheet, full body, front view, neutral pose, plain light-grey studio background, consistent design. ` +
        `Name: ${form.name}. Face: ${form.face}. Hair: ${form.hair}. Body: ${form.body}. Clothing: ${form.clothing}. ${form.extra_notes}`;
      const { generation } = await api<{ generation: Gen }>("/api/generate/image", {
        method: "POST", json: { operation: "text_to_image", provider: "gemini", prompt, aspectRatio: "3:4", count: 1, referencePaths: form.refs.map((r) => r.path).slice(0, 3) },
      });
      setRefJob(generation);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };

  const field = (k: keyof Omit<Form, "refs" | "voice_id">, label: string, ph: string, rows = 2) => (
    <div>
      <span className="label">{label}</span>
      <textarea rows={rows} className="input resize-none" value={form[k]} placeholder={ph} maxLength={k === "name" ? 80 : 600} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </div>
  );

  return (
    <div>
      <PageHeader title="Character Library" subtitle="Save characters once, reuse them everywhere for a consistent look." actions={<button className="btn-primary" onClick={() => open()}><Plus className="h-4 w-4" /> New character</button>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div>
          {chars === null ? <div className="flex justify-center p-10"><Spinner /></div> : chars.length === 0 ? (
            <Empty icon={<UserRound className="h-8 w-8" />} title="No characters yet">Create a character with a description and 1–6 reference images. Pick it in any studio to keep the face, hair and outfit the same.</Empty>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {chars.map((c) => (
                <button key={c.id} onClick={() => open(c)} className={`card overflow-hidden text-left transition hover:border-accent/50 ${editing === c.id ? "border-accent" : ""}`}>
                  <div className="aspect-[4/3] bg-black/40">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {c.reference_urls[0] ? <img src={c.reference_urls[0]} alt={c.name} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-muted"><UserRound className="h-10 w-10" /></div>}
                  </div>
                  <div className="p-3">
                    <div className="flex items-center justify-between"><p className="font-semibold text-white">{c.name}</p><Badge>{c.code}</Badge></div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted">{[c.face, c.hair, c.clothing].filter(Boolean).join(" · ") || c.extra_notes || "No description"}</p>
                    <div className="mt-2 flex gap-1.5">
                      <Badge tone={c.reference_paths.length ? "green" : "amber"}>{c.reference_paths.length} refs</Badge>
                      {c.voice_id && <Badge tone="blue">voice set</Badge>}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {editing && (
          <div className="card h-fit space-y-4 p-5 lg:sticky lg:top-20">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-white">{editing === "new" ? "New character" : "Edit character"}</h2>
              <button onClick={() => setEditing(null)} className="text-muted hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div><span className="label">Character name</span><input className="input" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Luna" /></div>
            {field("face", "Face", "Round face, big amber eyes, freckles, small nose")}
            {field("hair", "Hair style", "Short curly black hair with a red clip")}
            {field("body", "Body appearance", "Small, 8 years old, slim")}
            {field("clothing", "Clothing", "Yellow raincoat, blue rubber boots")}
            {field("extra_notes", "Other notes", "Always carries a paper lantern")}
            <div>
              <span className="label">Voice</span>
              <select className="input" value={form.voice_id} onChange={(e) => setForm({ ...form, voice_id: e.target.value })}>
                <option value="">{data.providers.elevenlabs.configured ? "No voice" : "Connect ElevenLabs to choose voices"}</option>
                {voices.map((v) => <option key={v.voice_id} value={v.voice_id}>{voiceLabel(v)}</option>)}
              </select>
            </div>
            <div>
              <span className="label">Reference images ({form.refs.length}/6)</span>
              <div className="mb-2 flex flex-wrap gap-2">
                {form.refs.map((r) => (
                  <div key={r.path} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.url} alt="" className="h-20 w-20 rounded-lg object-cover" />
                    <button onClick={() => setForm({ ...form, refs: form.refs.filter((x) => x.path !== r.path) })} className="absolute -right-1 -top-1 rounded-full bg-black p-0.5"><X className="h-3 w-3" /></button>
                  </div>
                ))}
              </div>
              {form.refs.length < 6 && <UploadField label="" value={adding} onChange={(u) => { if (u) setForm((f) => ({ ...f, refs: [...f.refs, u] })); setAdding(null); }} hint="Clear, well-lit face and full body" />}
              <button className="btn-ghost mt-2 w-full" disabled={!!busy || !form.name || !data.providers.gemini.configured} onClick={generateRef}>
                {busy === "ref" ? <Spinner /> : <Sparkles className="h-4 w-4" />} Generate a reference with AI
              </button>
            </div>
            {refJob && (
              <GenerationCard initial={refJob} compact useLabel="Add as reference" onUse={(g, i) => {
                const o = g.outputs[i];
                if (o?.url && form.refs.length < 6) setForm((f) => ({ ...f, refs: [...f.refs, { path: o.path, mime: o.mime, url: o.url! }] }));
              }} />
            )}
            {err && <p className="text-sm text-red-300">{err}</p>}
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={!!busy || !form.name.trim()} onClick={save}>{busy === "save" ? <Spinner /> : <Save className="h-4 w-4" />} Save character</button>
              {editing !== "new" && <button className="btn-danger" onClick={() => remove(editing)} aria-label="Delete"><Trash2 className="h-4 w-4" /></button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
