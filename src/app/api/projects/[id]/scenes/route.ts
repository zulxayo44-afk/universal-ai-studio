import { z } from "zod";
import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { sceneSchema } from "@/lib/validation";
import { getOwnedProject, getScenes, projectBundle } from "@/lib/projects";

type Ctx = { params: Promise<{ id: string }> };

/** Replace the timeline: upserts given scenes in order and removes scenes not present. */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  await getOwnedProject(user.id, id);
  const { scenes } = z.object({ scenes: z.array(sceneSchema).max(60) }).parse(await req.json());
  const db = adminClient();

  // Linked generation ids must belong to this user.
  const linked = scenes.flatMap((s) => [s.image_generation_id, s.video_generation_id, s.audio_generation_id]).filter(Boolean) as string[];
  if (linked.length) {
    const { count } = await db.from("generations").select("id", { count: "exact", head: true }).in("id", linked).eq("user_id", user.id);
    if ((count ?? 0) !== new Set(linked).size) throw new Error("Invalid generation reference");
  }

  const existing = await getScenes(id);
  const keep = new Set(scenes.map((s) => s.id).filter(Boolean));
  const toDelete = existing.filter((s) => !keep.has(s.id)).map((s) => s.id);
  if (toDelete.length) await db.from("scenes").delete().in("id", toDelete).eq("project_id", id);

  for (const [i, s] of scenes.entries()) {
    const row = { ...s, position: i, project_id: id, user_id: user.id };
    if (s.id && existing.some((e) => e.id === s.id)) {
      await db.from("scenes").update(row as never).eq("id", s.id).eq("project_id", id);
    } else {
      const { id: _drop, ...insert } = row;
      void _drop;
      await db.from("scenes").insert(insert as never);
    }
  }
  await db.from("projects").update({ status: "editing" } as never).eq("id", id);
  return json(await projectBundle(user.id, id));
});
