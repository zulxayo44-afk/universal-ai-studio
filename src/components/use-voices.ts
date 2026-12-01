"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";

export type Voice = { voice_id: string; name: string; gender?: string; accent?: string; age?: string; preview_url?: string };

export function useVoices(enabled: boolean) {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    api<{ voices: Voice[] }>("/api/voices").then((r) => setVoices(r.voices)).catch((e) => setError(e.message));
  }, [enabled]);
  return { voices, error };
}

export function voiceLabel(v: Voice) {
  return [v.name, v.gender, v.accent].filter(Boolean).join(" · ");
}
