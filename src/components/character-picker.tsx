"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { UserRound } from "lucide-react";
import { api } from "@/lib/client-api";

export type CharacterLite = { id: string; name: string; code: string; reference_urls: (string | null)[]; voice_id?: string | null };

export function useCharacters() {
  const [chars, setChars] = useState<CharacterLite[] | null>(null);
  useEffect(() => {
    api<{ characters: CharacterLite[] }>("/api/characters").then((r) => setChars(r.characters)).catch(() => setChars([]));
  }, []);
  return chars;
}

export function CharacterPicker({ value, onChange, max = 3 }: { value: string[]; onChange: (ids: string[]) => void; max?: number }) {
  const chars = useCharacters();
  return (
    <div>
      <span className="label">Characters (consistency)</span>
      {chars === null ? (
        <p className="text-xs text-muted">Loading…</p>
      ) : chars.length === 0 ? (
        <p className="text-xs text-muted">
          No saved characters. <Link href="/characters" className="text-violet-300 hover:underline">Create one</Link> to keep faces and outfits consistent.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {chars.map((c) => {
            const on = value.includes(c.id);
            return (
              <button
                type="button"
                key={c.id}
                onClick={() => onChange(on ? value.filter((v) => v !== c.id) : value.length >= max ? value : [...value, c.id])}
                className={clsx("chip inline-flex items-center gap-2 py-1 pl-1", on && "chip-on")}
                title={c.code}
              >
                {c.reference_urls[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.reference_urls[0]} alt="" className="h-6 w-6 rounded-md object-cover" />
                ) : (
                  <UserRound className="h-6 w-6 rounded-md bg-line p-1" />
                )}
                {c.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
