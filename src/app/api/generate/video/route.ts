import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { enforceGenerationRateLimit } from "@/lib/rate-limit";
import { videoRequestSchema } from "@/lib/validation";
import { dispatchVideo } from "@/lib/dispatch";
import { publicGeneration } from "@/lib/jobs";

export const maxDuration = 120;

export const POST = handle(async (req: Request) => {
  const user = await requireApiUser();
  const body = videoRequestSchema.parse(await req.json());
  await enforceGenerationRateLimit(user.id);
  const gen = await dispatchVideo(user, body);
  return json({ generation: publicGeneration(gen) }, 202);
});
