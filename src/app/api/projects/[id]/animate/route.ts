import { z } from "zod";
import { handle, json, HttpError } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { enforceGenerationRateLimit } from "@/lib/rate-limit";
import { adminClient } from "@/lib/supabase/admin";
import { dispatchImage, dispatchVideo, dispatchVoice, dispatchMusic } from "@/lib/dispatch";
import { loadCharacters } from "@/lib/characters";
import { getOwnedProject, getScenes } from "@/lib/projects";
import { videoRatioFor } from "@/lib/cartoon";
import { publicGeneration } from "@/lib/jobs";
import { IMAGE_ASPECTS } from "@/lib/catalog";

export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  step: z.enum(["image", "video", "audio", "music"]),
  sceneId: z.string().uuid().optional(),
  musicPrompt: z.string().trim().max(500).optional(),
  defaultVoiceId: z.string().max(64).optional(),
});

/** One pipeline step for a scene: scene image → animation → dialogue audio, or project music. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  const project = await getOwnedProject(user.id, id);
  const b = body.parse(await req.json());
  await enforceGenerationRateLimit(user.id);
  const db = adminClient();

  if (b.step === "music") {
    const prompt = b.musicPrompt || (project.script as { music?: string } | null)?.music || "Gentle, uplifting orchestral cartoon score";
    const scenes = await getScenes(id);
    const seconds = Math.min(180, Math.max(10, scenes.reduce((n, s) => n + s.duration_seconds, 0)));
    const gen = await dispatchMusic(user, { prompt, seconds, projectId: id });
    await db.from("projects").update({ music_generation_id: gen.id } as never).eq("id", id);
    return json({ generation: publicGeneration(gen) }, 202);
  }

  if (!b.sceneId) throw new HttpError(400, "sceneId is required.");
  const scene = (await getScenes(id)).find((s) => s.id === b.sceneId);
  if (!scene) throw new HttpError(404, "Scene not found.");

  if (b.step === "image") {
    const aspect = (IMAGE_ASPECTS as readonly string[]).includes(project.aspect_ratio) ? project.aspect_ratio : "16:9";
    const gen = await dispatchImage(user, {
      operation: "text_to_image",
      provider: "gemini",
      prompt: `${scene.description ?? scene.title ?? ""}\nStyle: ${project.style ?? "cartoon"}. Cinematic animation frame, no text, no captions.`,
      aspectRatio: aspect as (typeof IMAGE_ASPECTS)[number],
      imageSize: "1K",
      count: 1,
      referencePaths: [],
      characterIds: scene.character_ids.slice(0, 3),
      projectId: id,
    });
    await db.from("scenes").update({ image_generation_id: gen.id } as never).eq("id", scene.id);
    return json({ generation: publicGeneration(gen) }, 202);
  }

  if (b.step === "video") {
    if (!scene.image_generation_id) throw new HttpError(400, "Generate the scene image first.");
    const { data: img } = await db.from("generations").select("status, outputs").eq("id", scene.image_generation_id).eq("user_id", user.id).single();
    const imgRow = img as { status: string; outputs: { path: string }[] } | null;
    if (!imgRow || imgRow.status !== "succeeded" || !imgRow.outputs[0]) throw new HttpError(400, "The scene image isn't ready yet.");
    const gen = await dispatchVideo(user, {
      operation: "image_to_video",
      model: "gen4.5",
      prompt: `${scene.description ?? ""}`.slice(0, 700) || "Gentle natural motion",
      ratio: videoRatioFor(project.aspect_ratio),
      duration: Math.min(10, Math.max(2, scene.duration_seconds)),
      camera: scene.camera ?? "none",
      sourcePath: imgRow.outputs[0].path,
      characterIds: [],
      projectId: id,
    });
    await db.from("scenes").update({ video_generation_id: gen.id } as never).eq("id", scene.id);
    return json({ generation: publicGeneration(gen) }, 202);
  }

  // audio: scene dialogue
  if (!scene.dialogue.length) throw new HttpError(400, "This scene has no dialogue.");
  const chars = await loadCharacters(user.id, scene.character_ids).catch(() => []);
  const voiceFor = (name: string, explicit?: string) =>
    explicit || chars.find((c) => c.name.toLowerCase() === name.toLowerCase())?.voice_id || b.defaultVoiceId;
  const lines = scene.dialogue.map((d) => ({ speaker: d.character, text: d.line, voiceId: voiceFor(d.character, d.voice_id) ?? "" }));
  const missing = lines.filter((l) => !l.voiceId).map((l) => l.speaker);
  if (missing.length) throw new HttpError(400, `Assign a voice to: ${[...new Set(missing)].join(", ")} (in the Characters library or pick a default voice).`);
  const gen =
    lines.length === 1
      ? await dispatchVoice(user, { mode: "tts", text: lines[0].text, voiceId: lines[0].voiceId, lines: [], stability: 0.5, similarity: 0.75, projectId: id })
      : await dispatchVoice(user, { mode: "dialogue", text: "", lines, stability: 0.5, similarity: 0.75, projectId: id });
  await db.from("scenes").update({ audio_generation_id: gen.id } as never).eq("id", scene.id);
  return json({ generation: publicGeneration(gen) }, 202);
});
