import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";

export type Character = {
  id: string;
  user_id: string;
  code: string;
  name: string;
  face: string | null;
  hair: string | null;
  clothing: string | null;
  body: string | null;
  extra_notes: string | null;
  voice_id: string | null;
  reference_paths: string[];
};

export async function loadCharacters(userId: string, ids: string[]): Promise<Character[]> {
  if (ids.length === 0) return [];
  const { data } = await adminClient().from("characters").select("*").eq("user_id", userId).in("id", ids);
  const rows = (data ?? []) as Character[];
  if (rows.length !== new Set(ids).size) throw new HttpError(404, "One or more characters were not found.");
  return rows;
}

/** A compact, repeatable "character sheet" that is injected into every prompt using the character. */
export function characterSheet(c: Character) {
  const bits = [
    c.face && `face: ${c.face}`,
    c.hair && `hair: ${c.hair}`,
    c.body && `body: ${c.body}`,
    c.clothing && `clothing: ${c.clothing}`,
    c.extra_notes && `notes: ${c.extra_notes}`,
  ].filter(Boolean);
  return `${c.name} [${c.code}] — ${bits.join("; ")}`;
}

export function charactersBlock(chars: Character[]) {
  if (chars.length === 0) return "";
  return (
    "\n\nCHARACTER CONSISTENCY — these characters must look exactly the same as in their reference images " +
    "(same face, hairstyle, body proportions and outfit):\n" +
    chars.map((c) => `- ${characterSheet(c)}`).join("\n")
  );
}
