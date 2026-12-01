"use client";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { api, type Gen } from "@/lib/client-api";
import { GenerationCard } from "@/components/generation-card";
import { Empty, Spinner } from "@/components/ui";

const FILTERS = [
  { id: "", label: "All" }, { id: "image", label: "Images" }, { id: "video", label: "Videos" }, { id: "audio", label: "Audio" },
];
const PAGE = 24;

function fetchPage(kind: string, saved: boolean, before?: string) {
  const q = new URLSearchParams({ limit: String(PAGE) });
  if (kind) q.set("kind", kind);
  if (saved) q.set("saved", "1");
  if (before) q.set("before", before);
  return api<{ generations: Gen[] }>(`/api/jobs?${q}`).then((r) => r.generations);
}

export function HistoryGrid() {
  const [kind, setKind] = useState("");
  const [saved, setSaved] = useState(false);
  const [rows, setRows] = useState<Gen[] | null>(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let live = true;
    fetchPage(kind, saved)
      .then((g) => {
        if (!live) return;
        setRows(g.filter((x) => x.kind !== "text"));
        setMore(g.length === PAGE);
      })
      .catch(() => live && setRows([]));
    return () => { live = false; };
  }, [kind, saved]);

  const loadMore = async () => {
    if (!rows) return;
    setLoading(true);
    try {
      const g = await fetchPage(kind, saved, rows[rows.length - 1]?.created_at);
      setRows([...rows, ...g.filter((x) => x.kind !== "text")]);
      setMore(g.length === PAGE);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2">
        {FILTERS.map((f) => <button key={f.id} onClick={() => { setRows(null); setKind(f.id); }} className={clsx("chip", kind === f.id && "chip-on")}>{f.label}</button>)}
        <button onClick={() => { setRows(null); setSaved(!saved); }} className={clsx("chip ml-auto", saved && "chip-on")}>Saved only</button>
      </div>
      {rows === null ? <div className="flex justify-center p-10"><Spinner /></div> : rows.length === 0 ? (
        <Empty title={saved ? "Your library is empty" : "No generations yet"}>{saved ? "Press “Save to library” on any result to keep it here." : "Head to a studio to create something."}</Empty>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{rows.map((g) => <GenerationCard key={g.id} initial={g} />)}</div>
          {more && <div className="mt-6 flex justify-center"><button className="btn-ghost" disabled={loading} onClick={loadMore}>{loading && <Spinner />} Load more</button></div>}
        </>
      )}
    </div>
  );
}
