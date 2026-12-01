import { z } from "zod";
import { IMAGE_ASPECTS, IMAGE_SIZES } from "@/lib/catalog";

const path = z.string().min(3).max(500);
const prompt = z.string().trim().min(1, "Prompt is required").max(4000);

export const imageRequestSchema = z.object({
  operation: z.enum(["text_to_image", "image_edit", "remove_background", "replace_background"]),
  provider: z.enum(["gemini", "runway"]).default("gemini"),
  prompt: z.string().trim().max(4000).default(""),
  aspectRatio: z.enum(IMAGE_ASPECTS).default("1:1"),
  imageSize: z.enum(IMAGE_SIZES).default("1K"),
  count: z.number().int().min(1).max(4).default(1),
  sourcePath: path.optional(),
  referencePaths: z.array(path).max(6).default([]),
  characterIds: z.array(z.string().uuid()).max(3).default([]),
  projectId: z.string().uuid().optional(),
});
export type ImageRequest = z.infer<typeof imageRequestSchema>;

export const videoRequestSchema = z.object({
  operation: z.enum(["text_to_video", "image_to_video", "video_to_video"]),
  model: z.string().min(2).max(60),
  prompt: z.string().trim().max(1000).default(""),
  ratio: z.string().regex(/^\d{3,4}:\d{3,4}$/).optional(),
  duration: z.number().int().min(2).max(15).optional(),
  camera: z.string().max(40).default("none"),
  sourcePath: path.optional(),
  characterIds: z.array(z.string().uuid()).max(3).default([]),
  projectId: z.string().uuid().optional(),
  seed: z.number().int().min(0).max(4294967295).optional(),
});
export type VideoRequest = z.infer<typeof videoRequestSchema>;

export const voiceRequestSchema = z.object({
  mode: z.enum(["tts", "dialogue"]).default("tts"),
  text: z.string().trim().max(5000).default(""),
  voiceId: z.string().max(64).optional(),
  lines: z
    .array(z.object({ speaker: z.string().max(60), voiceId: z.string().max(64), text: z.string().trim().min(1).max(1000) }))
    .max(40)
    .default([]),
  stability: z.number().min(0).max(1).default(0.5),
  similarity: z.number().min(0).max(1).default(0.75),
  projectId: z.string().uuid().optional(),
});
export type VoiceRequest = z.infer<typeof voiceRequestSchema>;

export const musicRequestSchema = z.object({
  prompt,
  seconds: z.number().int().min(10).max(180).default(30),
  projectId: z.string().uuid().optional(),
});

export const characterSchema = z.object({
  name: z.string().trim().min(1).max(80),
  face: z.string().trim().max(600).default(""),
  hair: z.string().trim().max(300).default(""),
  clothing: z.string().trim().max(600).default(""),
  body: z.string().trim().max(400).default(""),
  extra_notes: z.string().trim().max(1000).default(""),
  voice_id: z.string().max(64).nullable().optional(),
  reference_paths: z.array(path).max(6).default([]),
});

export const projectSchema = z.object({
  title: z.string().trim().min(1).max(120),
  story: z.string().trim().max(8000).default(""),
  style: z.string().trim().max(200).default("Pixar-style 3D cartoon, vibrant colors, soft lighting"),
  aspect_ratio: z.enum(["16:9", "9:16", "1:1"]).default("16:9"),
});

export const sceneSchema = z.object({
  id: z.string().uuid().optional(),
  position: z.number().int().min(0).max(500),
  title: z.string().max(200).nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
  camera: z.string().max(40).nullable().optional(),
  duration_seconds: z.number().int().min(2).max(15).default(5),
  dialogue: z
    .array(z.object({ character: z.string().max(80), line: z.string().max(1000), voice_id: z.string().max(64).optional() }))
    .max(20)
    .default([]),
  character_ids: z.array(z.string().uuid()).max(5).default([]),
  image_generation_id: z.string().uuid().nullable().optional(),
  video_generation_id: z.string().uuid().nullable().optional(),
  audio_generation_id: z.string().uuid().nullable().optional(),
});
