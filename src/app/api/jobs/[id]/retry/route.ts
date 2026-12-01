import { handle, json, HttpError } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { enforceGenerationRateLimit } from "@/lib/rate-limit";
import { getOwnedGeneration, publicGeneration } from "@/lib/jobs";
import { imageRequestSchema, videoRequestSchema, voiceRequestSchema, musicRequestSchema } from "@/lib/validation";
import { dispatchImage, dispatchVideo, dispatchVoice, dispatchMusic } from "@/lib/dispatch";

export const maxDuration = 300;

/** Re-run a generation with the exact same validated parameters (charged again only if it succeeds). */
export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireApiUser();
  const { id } = await params;
  const orig = await getOwnedGeneration(user.id, id);
  await enforceGenerationRateLimit(user.id);
  let gen;
  if (orig.kind === "image") gen = await dispatchImage(user, imageRequestSchema.parse(orig.params), orig.id);
  else if (orig.kind === "video" && orig.operation !== "export") gen = await dispatchVideo(user, videoRequestSchema.parse(orig.params), orig.id);
  else if (orig.operation === "music") gen = await dispatchMusic(user, musicRequestSchema.parse(orig.params), orig.id);
  else if (orig.kind === "audio") gen = await dispatchVoice(user, voiceRequestSchema.parse(orig.params), orig.id);
  else throw new HttpError(400, "This job type can't be retried from here. Re-run it from its studio.");
  return json({ generation: publicGeneration(gen) }, 202);
});
