import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { characterSchema } from "@/lib/validation";
import { assertOwnedPath, signedUrls } from "@/lib/storage";
import type { Character } from "@/lib/characters";

export const GET = handle(async () => {
  const user = await requireApiUser();
  const { data } = await adminClient().from("characters").select("*").eq("user_id", user.id).order("created_at", { ascending: false });
  const rows = (data ?? []) as Character[];
  const urls = await signedUrls(rows.flatMap((r) => r.reference_paths));
  return json({ characters: rows.map((r) => ({ ...r, reference_urls: r.reference_paths.map((p) => urls[p] ?? null) })) });
});

export const POST = handle(async (req: Request) => {
  const user = await requireApiUser();
  const body = characterSchema.parse(await req.json());
  body.reference_paths.forEach((p) => assertOwnedPath(user.id, p));
  const { data, error } = await adminClient().from("characters").insert({ ...body, user_id: user.id } as never).select("*").single();
  if (error) throw new Error(error.message);
  return json({ character: data }, 201);
});
