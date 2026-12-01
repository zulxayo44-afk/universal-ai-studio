import "server-only";
import { HttpError } from "@/lib/http";
import { priceFor } from "@/lib/pricing-server";
import { requireProvider } from "@/lib/providers/registry";
import { geminiGenerateImage } from "@/lib/providers/gemini";
import { runway, runwayTag } from "@/lib/providers/runway";
import { textToSpeech, textToDialogue, composeMusic } from "@/lib/providers/elevenlabs";
import { loadCharacters, charactersBlock } from "@/lib/characters";
import { assertOwnedPath, getObject, signedUrl } from "@/lib/storage";
import { probeDuration } from "@/lib/media";
import { createGeneration, runSync, runAsync, type Generation } from "@/lib/jobs";
import { CAMERA_MOVES, RUNWAY_IMAGE_RATIO, VIDEO_MODELS } from "@/lib/catalog";
import type { ImageRequest, VideoRequest, VoiceRequest } from "@/lib/validation";
import type { BinaryOutput } from "@/lib/providers/types";

type User = { id: string };

// ---------------------------------------------------------------- images

function imagePrompt(req: ImageRequest, charBlock: string) {
  const p = req.prompt.trim();
  switch (req.operation) {
    case "text_to_image":
      return p + charBlock;
    case "image_edit":
      return `Edit the first provided image according to this instruction: ${p}\nKeep everything that the instruction does not mention unchanged.${charBlock}`;
    case "remove_background":
      return (
        "Remove the background of the first provided image. Keep the main subject exactly as it is — same pose, colors, details and " +
        "crisp clean edges — and place it on a pure solid white (#FFFFFF) seamless background with no shadows." +
        (p ? `\nAdditional instruction: ${p}` : "")
      );
    case "replace_background":
      return (
        `Replace the background of the first provided image with: ${p}\n` +
        "Keep the main subject identical (pose, face, clothing, proportions) and match lighting, perspective and color grading to the new background." +
        charBlock
      );
  }
}

export async function dispatchImage(user: User, req: ImageRequest, retryOf?: string | null): Promise<Generation> {
  if (req.operation === "text_to_image" && !req.prompt) throw new HttpError(400, "Prompt is required.");
  if (req.operation !== "text_to_image" && !req.sourcePath) throw new HttpError(400, "Upload or pick a source image first.");
  if ((req.operation === "image_edit" || req.operation === "replace_background") && !req.prompt) {
    throw new HttpError(400, req.operation === "image_edit" ? "Describe the edit." : "Describe the new background.");
  }
  if (req.sourcePath) assertOwnedPath(user.id, req.sourcePath);
  req.referencePaths.forEach((p) => assertOwnedPath(user.id, p));

  const chars = await loadCharacters(user.id, req.characterIds);
  const charBlock = charactersBlock(chars);
  const charRefs = chars.flatMap((c) => c.reference_paths.slice(0, 2));
  const prompt = imagePrompt(req, charBlock);

  if (req.provider === "runway") {
    if (req.operation !== "text_to_image") throw new HttpError(400, "Runway is used for text-to-image only. Use Gemini for editing.");
    const ratio = RUNWAY_IMAGE_RATIO[req.aspectRatio];
    if (!ratio) throw new HttpError(400, `Runway Gen-4 Image does not support ${req.aspectRatio}. Choose 1:1, 16:9, 9:16, 4:3 or 3:4.`);
    const models = await requireProvider("runway");
    const model = models.image || "gen4_image";
    const cost = await priceFor("text_to_image", { outputs: 1 });
    const gen = await createGeneration({
      userId: user.id, kind: "image", operation: req.operation, provider: "runway", model,
      prompt: req.prompt, params: { ...req, count: 1 }, projectId: req.projectId, cost, retryOf,
    });
    // Runway references are tagged and referred to as @Tag in the prompt.
    const refs: { uri: string; tag?: string }[] = [];
    let promptText = req.prompt;
    for (let i = 0; i < chars.length && refs.length < 3; i++) {
      const c = chars[i];
      if (!c.reference_paths[0]) continue;
      const tag = runwayTag(c.name, i);
      refs.push({ uri: await signedUrl(c.reference_paths[0]), tag });
      promptText = `@${tag} ${promptText}`;
    }
    for (const p of req.referencePaths) {
      if (refs.length >= 3) break;
      refs.push({ uri: await signedUrl(p) });
    }
    await runAsync(gen, () =>
      runway.textToImage({ model, promptText: promptText.slice(0, 1000), ratio, referenceImages: refs.length ? refs : undefined }),
    "/api/generate/image");
    return gen;
  }

  const models = await requireProvider("gemini");
  const model = models.image || "gemini-3.1-flash-image";
  const cost = await priceFor(req.operation, { outputs: req.count });
  const gen = await createGeneration({
    userId: user.id, kind: "image", operation: req.operation, provider: "gemini", model,
    prompt: req.prompt, params: req, projectId: req.projectId, cost, retryOf,
  });

  await runSync(gen, async () => {
    const inputPaths = [...(req.sourcePath ? [req.sourcePath] : []), ...req.referencePaths, ...charRefs].slice(0, 8);
    const images = await Promise.all(inputPaths.map((p) => getObject(p).then((o) => ({ mime: o.mime, data: o.buffer }))));
    const settled = await Promise.allSettled(
      Array.from({ length: req.count }, (_, i) =>
        geminiGenerateImage({
          model,
          prompt: req.count > 1 ? `${prompt}\n(Variation ${i + 1} of ${req.count} — vary composition and details.)` : prompt,
          images,
          aspectRatio: req.operation === "text_to_image" ? req.aspectRatio : undefined,
          imageSize: req.imageSize,
        }),
      ),
    );
    const outputs: BinaryOutput[] = settled.flatMap((s) => (s.status === "fulfilled" ? s.value.slice(0, 1) : []));
    if (outputs.length === 0) throw (settled.find((s) => s.status === "rejected") as PromiseRejectedResult).reason;
    const perImage = Math.floor(cost / req.count);
    return { outputs, actualCost: perImage * outputs.length };
  }, { route: "/api/generate/image" });
  return gen;
}

// ---------------------------------------------------------------- video

export async function dispatchVideo(user: User, req: VideoRequest, retryOf?: string | null): Promise<Generation> {
  const model = VIDEO_MODELS.find((m) => m.id === req.model);
  if (!model || !model.ops.includes(req.operation)) throw new HttpError(400, `Model ${req.model} does not support ${req.operation}.`);
  const ratios = model.ratios[req.operation] ?? [];
  if (ratios.length && (!req.ratio || !ratios.includes(req.ratio))) {
    throw new HttpError(400, `Ratio must be one of: ${ratios.join(", ")}`);
  }
  if (model.durations.length && (!req.duration || !model.durations.includes(req.duration))) {
    throw new HttpError(400, `Duration must be one of: ${model.durations.join(", ")} seconds`);
  }
  if (req.operation === "text_to_video" && !req.prompt) throw new HttpError(400, "Prompt is required.");
  if (req.operation !== "text_to_video") {
    if (!req.sourcePath) throw new HttpError(400, req.operation === "image_to_video" ? "Choose a start image." : "Choose a source video.");
    assertOwnedPath(user.id, req.sourcePath);
  }
  if (req.operation === "video_to_video" && !req.prompt) throw new HttpError(400, "Describe how to transform the video.");

  const models = await requireProvider("runway");
  const chars = await loadCharacters(user.id, req.characterIds);
  const camera = CAMERA_MOVES.find((c) => c.id === req.camera)?.prompt ?? "";
  const charLine = chars.length
    ? ` Characters: ${chars.map((c) => `${c.name} (${[c.face, c.hair, c.clothing].filter(Boolean).join(", ")})`).join("; ")}.`
    : "";
  const promptText = `${req.prompt}${charLine}${camera ? ` ${camera}` : ""}`.trim().slice(0, 1000);

  let seconds = req.duration ?? 5;
  if (req.operation === "video_to_video") {
    const src = await getObject(req.sourcePath!);
    const d = await probeDuration(src.buffer, src.mime.includes("quicktime") ? "mov" : "mp4");
    if (d === null) throw new HttpError(400, "Could not read the source video.");
    if (d > 30.5) throw new HttpError(400, "Source video must be 30 seconds or shorter.");
    seconds = Math.ceil(d);
  }
  const cost = await priceFor(req.operation, { seconds });
  const modelId = req.model || models[req.operation];
  const gen = await createGeneration({
    userId: user.id, kind: "video", operation: req.operation, provider: "runway", model: modelId,
    prompt: req.prompt, params: { ...req, billedSeconds: seconds }, projectId: req.projectId, cost, retryOf,
  });

  await runAsync(gen, async () => {
    if (req.operation === "text_to_video") {
      return runway.textToVideo({ model: modelId, promptText, ratio: req.ratio, duration: req.duration, seed: req.seed });
    }
    const uri = await signedUrl(req.sourcePath!, 60 * 60 * 6);
    if (req.operation === "image_to_video") {
      return runway.imageToVideo({ model: modelId, promptImage: uri, promptText: promptText || undefined, ratio: req.ratio, duration: req.duration, seed: req.seed });
    }
    return runway.videoToVideo({ model: modelId, videoUri: uri, promptText, seed: req.seed });
  }, "/api/generate/video");
  return gen;
}

// ---------------------------------------------------------------- voice

export async function dispatchVoice(user: User, req: VoiceRequest, retryOf?: string | null): Promise<Generation> {
  const models = await requireProvider("elevenlabs");

  if (req.mode === "dialogue") {
    if (req.lines.length < 1) throw new HttpError(400, "Add at least one dialogue line.");
    const chars = req.lines.reduce((n, l) => n + l.text.length, 0);
    if (chars > 2000) throw new HttpError(400, `Dialogue is ${chars} characters — keep it under 2,000 per generation.`);
    if (new Set(req.lines.map((l) => l.voiceId)).size > 10) throw new HttpError(400, "A dialogue can use at most 10 different voices.");
    const cost = await priceFor("text_to_speech", { chars });
    const gen = await createGeneration({
      userId: user.id, kind: "audio", operation: "dialogue", provider: "elevenlabs", model: "text-to-dialogue",
      prompt: req.lines.map((l) => `${l.speaker}: ${l.text}`).join("\n").slice(0, 4000), params: req, projectId: req.projectId, cost, retryOf,
    });
    await runSync(gen, async () => ({ outputs: [await textToDialogue(req.lines.map((l) => ({ text: l.text, voice_id: l.voiceId })))] }), { route: "/api/generate/voice" });
    return gen;
  }

  if (!req.text) throw new HttpError(400, "Enter some text.");
  if (!req.voiceId) throw new HttpError(400, "Choose a voice.");
  const modelId = models.tts || "eleven_multilingual_v2";
  const cost = await priceFor("text_to_speech", { chars: req.text.length });
  const gen = await createGeneration({
    userId: user.id, kind: "audio", operation: "text_to_speech", provider: "elevenlabs", model: modelId,
    prompt: req.text, params: req, projectId: req.projectId, cost, retryOf,
  });
  await runSync(gen, async () => ({
    outputs: [await textToSpeech({ voiceId: req.voiceId!, text: req.text, modelId, stability: req.stability, similarity: req.similarity })],
  }), { route: "/api/generate/voice" });
  return gen;
}

export async function dispatchMusic(user: User, req: { prompt: string; seconds: number; projectId?: string }, retryOf?: string | null) {
  const models = await requireProvider("elevenlabs");
  const modelId = models.music || "music_v1";
  const cost = await priceFor("music", {});
  const gen = await createGeneration({
    userId: user.id, kind: "audio", operation: "music", provider: "elevenlabs", model: modelId,
    prompt: req.prompt, params: req, projectId: req.projectId, cost, retryOf,
  });
  await runSync(gen, async () => ({ outputs: [await composeMusic({ prompt: req.prompt, seconds: req.seconds, modelId })] }), { route: "/api/generate/music" });
  return gen;
}
