import { handle, json, HttpError } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { characterSchema } from "@/lib/validation";
import { assertOwnedPath } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  const body = characterSchema.partial().parse(await req.json());
  body.reference_paths?.forEach((p) => assertOwnedPath(user.id, p));
  const { data } = await adminClient().from("characters").update(body as never).eq("id", id).eq("user_id", user.id).select("*").maybeSingle();
  if (!data) throw new HttpError(404, "Character not found.");
  return json({ character: data });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  await adminClient().from("characters").delete().eq("id", id).eq("user_id", user.id);
  return json({ ok: true });
});
