import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { getOwnedGeneration, pollGeneration, withUrls, publicGeneration } from "@/lib/jobs";

export const maxDuration = 120;

/** Poll a job. For remote tasks this advances the job (download outputs, settle credits). */
export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireApiUser();
  const { id } = await params;
  const gen = await pollGeneration(await getOwnedGeneration(user.id, id));
  const [withUrl] = await withUrls([gen]);
  return json({ generation: publicGeneration(withUrl as typeof gen) });
});
