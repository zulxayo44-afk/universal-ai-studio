import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { enforceGenerationRateLimit } from "@/lib/rate-limit";
import { imageRequestSchema } from "@/lib/validation";
import { dispatchImage } from "@/lib/dispatch";
import { publicGeneration } from "@/lib/jobs";

export const maxDuration = 300;

export const POST = handle(async (req: Request) => {
  const user = await requireApiUser();
  const body = imageRequestSchema.parse(await req.json());
  await enforceGenerationRateLimit(user.id);
  const gen = await dispatchImage(user, body);
  return json({ generation: publicGeneration(gen) }, 202);
});
