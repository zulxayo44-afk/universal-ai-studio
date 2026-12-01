"use client";
import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { api } from "@/lib/client-api";
import { Spinner } from "./ui";

export type Uploaded = { path: string; mime: string; url: string };

export function UploadField({
  label,
  accept = "image/png,image/jpeg,image/webp",
  value,
  onChange,
  hint,
}: {
  label: string;
  accept?: string;
  value: Uploaded | null;
  onChange: (v: Uploaded | null) => void;
  hint?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api<Uploaded>("/api/uploads", { method: "POST", body: fd });
      onChange(res);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };

  return (
    <div>
      <span className="label">{label}</span>
      {value ? (
        <div className="relative overflow-hidden rounded-xl border border-line bg-black/40">
          {value.mime.startsWith("video/") ? (
            <video src={value.url} className="max-h-48 w-full object-contain" controls />
          ) : value.mime.startsWith("audio/") ? (
            <audio src={value.url} className="w-full p-2" controls />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value.url} alt="" className="max-h-48 w-full object-contain" />
          )}
          <button type="button" onClick={() => onChange(null)} className="absolute right-2 top-2 rounded-lg bg-black/70 p-1 text-white hover:bg-black" aria-label="Remove">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => ref.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) upload(f);
          }}
          className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-panel-2 px-4 py-6 text-sm text-muted transition hover:border-accent/60 hover:text-white"
        >
          {busy ? <Spinner /> : <ImagePlus className="h-5 w-5" />}
          <span>{busy ? "Uploading…" : "Click or drop a file"}</span>
          {hint && <span className="text-[11px]">{hint}</span>}
        </button>
      )}
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      {err && <p className="mt-1 text-xs text-red-300">{err}</p>}
    </div>
  );
}
