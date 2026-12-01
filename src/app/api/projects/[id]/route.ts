import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { projectSchema } from "@/lib/validation";
import { getOwnedProject, projectBundle } from "@/lib/projects";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  return json(await projectBundle(user.id, id));
});

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  await getOwnedProject(user.id, id);
  const body = projectSchema.partial().parse(await req.json());
  await adminClient().from("projects").update(body as never).eq("id", id);
  return json({ ok: true });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  await adminClient().from("projects").delete().eq("id", id).eq("user_id", user.id);
  return json({ ok: true });
});
