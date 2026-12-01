"use client";
import { useEffect, useRef, useState } from "react";
import { api, isTerminal, type Gen } from "@/lib/client-api";

/** Polls a generation until it finishes. Backs off from 2s to 8s. */
export function useJob(initial: Gen | null, onDone?: (g: Gen) => void) {
  const [gen, setGen] = useState<Gen | null>(initial);
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  const id = gen?.id;
  const status = gen?.status;
  useEffect(() => {
    if (!id || !status || isTerminal(status)) return;
    let delay = 2000;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const { generation } = await api<{ generation: Gen }>(`/api/jobs/${id}`);
        if (stopped) return;
        setGen(generation);
        if (isTerminal(generation.status)) {
          doneRef.current?.(generation);
          return;
        }
      } catch {
        /* network blip — keep polling */
      }
      delay = Math.min(delay * 1.3, 8000);
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, delay);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id, status]);

  return [gen, setGen] as const;
}
