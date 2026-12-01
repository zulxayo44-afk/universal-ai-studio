"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type Gen } from "@/lib/client-api";
import { GenerationCard } from "./generation-card";
import { Empty, Spinner } from "./ui";

/** Grid of a user's generations for one kind; new jobs are prepended via `extra`. */
export function RecentJobs({
  kind,
  extra,
  onUse,
  useLabel,
  emptyText,
}: {
  kind: "image" | "video" | "audio";
  extra: Gen[];
  onUse?: (g: Gen, i: number) => void;
  useLabel?: string;
  emptyText: string;
}) {
  const [rows, setRows] = useState<Gen[] | null>(null);
  const load = useCallback(() => {
    api<{ generations: Gen[] }>(`/api/jobs?kind=${kind}&limit=24`).then((r) => setRows(r.generations)).catch(() => setRows([]));
  }, [kind]);
  useEffect(load, [load]);

  const seen = new Set(extra.map((g) => g.id));
  const list = [...extra, ...(rows ?? []).filter((g) => !seen.has(g.id) && g.operation !== "export")];
  if (rows === null && extra.length === 0) return <div className="flex justify-center p-10"><Spinner /></div>;
  if (list.length === 0) return <Empty title="No generations yet">{emptyText}</Empty>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((g) => <GenerationCard key={g.id} initial={g} onUse={onUse} useLabel={useLabel} />)}
    </div>
  );
}
