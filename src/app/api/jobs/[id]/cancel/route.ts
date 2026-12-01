import { handle, json, HttpError } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { getOwnedGeneration, failGeneration, reload } from "@/lib/jobs";
import { adminClient } from "@/lib/supabase/admin";
import { runway } from "@/lib/providers/runway";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireApiUser();
  const { id } = await params;
  const gen = await getOwnedGeneration(user.id, id);
  if (gen.status !== "processing" || !gen.provider_task_id || gen.provider !== "runway") {
    throw new HttpError(400, "Only running video/Runway tasks can be cancelled.");
  }
  const { data } = await adminClient().from("generations").update({ status: "finalizing" } as never).eq("id", id).eq("status", "processing").select("id");
  if (!data?.length) return json({ generation: await reload(id) });
  try {
    await runway.cancelTask(gen.provider_task_id);
  } catch {}
  await failGeneration(gen, new Error("Cancelled by user. Credits returned."));
  await adminClient().from("generations").update({ status: "cancelled" } as never).eq("id", id);
  return json({ generation: await reload(id) });
});
