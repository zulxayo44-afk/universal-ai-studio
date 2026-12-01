import { z } from "zod";

export const scriptSchema = z.object({
  title: z.string().default("Untitled"),
  logline: z.string().default(""),
  characters: z
    .array(z.object({ name: z.string(), description: z.string().default(""), voice_gender: z.string().optional() }))
    .default([]),
  scenes: z
    .array(
      z.object({
        title: z.string().default(""),
        visual: z.string().default(""),
        camera: z.string().default("none"),
        duration_seconds: z.coerce.number().default(5),
        characters: z.array(z.string()).default([]),
        dialogue: z.array(z.object({ character: z.string(), line: z.string() })).default([]),
      }),
    )
    .min(1),
  music: z.string().default(""),
});
export type Script = z.infer<typeof scriptSchema>;

export const SCRIPT_SYSTEM = `You are a children's animation screenwriter and storyboard artist.
Turn the user's story into a short animated film script. Respond ONLY with JSON matching:
{
  "title": string,
  "logline": string,
  "characters": [{"name": string, "description": string (face, hair, body, clothing — very visual), "voice_gender": "male"|"female"}],
  "scenes": [{
    "title": string,
    "visual": string (one self-contained image prompt describing setting, characters' poses and action, lighting),
    "camera": one of "static","dolly_in","dolly_out","pan_left","pan_right","tilt_up","orbit","handheld","drone","crane_up",
    "duration_seconds": integer 4-10,
    "characters": [names appearing],
    "dialogue": [{"character": name, "line": short spoken line}]
  }],
  "music": string (a one-sentence background music prompt: genre, mood, instruments)
}
Keep scenes visually consistent, 4–12 scenes, dialogue lines short (under 20 words).`;

export function scriptPrompt(story: string, style: string, maxScenes: number) {
  return `Visual style: ${style}\nMaximum scenes: ${maxScenes}\n\nSTORY:\n${story}`;
}

/** Tolerant JSON extraction (handles ```json fences). */
export function parseScript(text: string): Script {
  const cleaned = text.replace(/^```(?:json)?/m, "").replace(/```\s*$/m, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < 0) throw new Error("The model did not return a script. Try again.");
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  const script = scriptSchema.parse(parsed);
  script.scenes = script.scenes.map((s) => ({
    ...s,
    duration_seconds: Math.min(10, Math.max(2, Math.round(s.duration_seconds || 5))),
  }));
  return script;
}

/** Runway gen4.5 image-to-video ratio for each project aspect. */
export function videoRatioFor(aspect: string) {
  if (aspect === "9:16") return "720:1280";
  if (aspect === "1:1") return "960:960";
  return "1280:720";
}
