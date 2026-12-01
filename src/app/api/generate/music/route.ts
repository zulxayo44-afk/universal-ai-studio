import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { enforceGenerationRateLimit } from "@/lib/rate-limit";
import { musicRequestSchema } from "@/lib/validation";
import { dispatchMusic } from "@/lib/dispatch";
import { publicGeneration } from "@/lib/jobs";

export const maxDuration = 300;

export const POST = handle(async (req: Request) => {
  const user = await requireApiUser();
  const body = musicRequestSchema.parse(await req.json());
  await enforceGenerationRateLimit(user.id);
  const gen = await dispatchMusic(user, body);
  return json({ generation: publicGeneration(gen) }, 202);
});
