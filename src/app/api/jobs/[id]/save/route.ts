import { z } from "zod";
import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { getOwnedGeneration } from "@/lib/jobs";

/** Save / unsave a generation to the user's library. */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireApiUser();
  const { id } = await params;
  const { saved } = z.object({ saved: z.boolean() }).parse(await req.json());
  await getOwnedGeneration(user.id, id);
  await adminClient().from("generations").update({ saved } as never).eq("id", id).eq("user_id", user.id);
  return json({ ok: true, saved });
});
