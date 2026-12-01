import { z } from "zod";
import { handle, json, HttpError } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { enforceGenerationRateLimit } from "@/lib/rate-limit";
import { adminClient } from "@/lib/supabase/admin";
import { priceFor } from "@/lib/pricing-server";
import { requireProvider } from "@/lib/providers/registry";
import { geminiGenerateText } from "@/lib/providers/gemini";
import { createGeneration, runSync, reload } from "@/lib/jobs";
import { SCRIPT_SYSTEM, scriptPrompt, parseScript, type Script } from "@/lib/cartoon";
import { getOwnedProject, projectBundle } from "@/lib/projects";

export const maxDuration = 180;

type Ctx = { params: Promise<{ id: string }> };

/** Story → structured script → scenes on the timeline (+ characters added to the library). */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  const project = await getOwnedProject(user.id, id);
  const { story, maxScenes } = z.object({ story: z.string().trim().min(20, "Write at least a couple of sentences.").max(8000), maxScenes: z.number().int().min(2).max(12).default(6) }).parse(await req.json());
  await enforceGenerationRateLimit(user.id);

  const models = await requireProvider("gemini");
  const model = models.text || "gemini-3.7-flash";
  const cost = await priceFor("script", {});
  const gen = await createGeneration({
    userId: user.id, kind: "text", operation: "script", provider: "gemini", model, prompt: story.slice(0, 4000),
    params: { maxScenes }, projectId: id, cost,
  });

  await runSync(gen, async () => {
    const text = await geminiGenerateText({ model, system: SCRIPT_SYSTEM, prompt: scriptPrompt(story, project.style ?? "", maxScenes), json: true });
    return { text: parseScript(text) };
  }, { wait: true, route: "/api/projects/script" });

  const done = await reload(gen.id);
  if (done.status !== "succeeded") throw new HttpError(502, done.error ?? "Script generation failed. Credits were not charged.");
  const script = done.result_text as Script;
  const db = adminClient();

  // Reuse library characters with the same name; create the rest.
  const { data: existing } = await db.from("characters").select("id, name").eq("user_id", user.id);
  const byName = new Map(((existing ?? []) as { id: string; name: string }[]).map((c) => [c.name.toLowerCase(), c.id]));
  for (const c of script.characters) {
    if (byName.has(c.name.toLowerCase())) continue;
    const { data } = await db.from("characters").insert({ user_id: user.id, name: c.name.slice(0, 80), extra_notes: c.description.slice(0, 1000) } as never).select("id").single();
    if (data) byName.set(c.name.toLowerCase(), (data as { id: string }).id);
  }

  await db.from("scenes").delete().eq("project_id", id);
  const rows = script.scenes.map((s, i) => ({
    project_id: id,
    user_id: user.id,
    position: i,
    title: s.title.slice(0, 200),
    description: s.visual.slice(0, 2000),
    camera: s.camera,
    duration_seconds: s.duration_seconds,
    dialogue: s.dialogue.slice(0, 20),
    character_ids: s.characters.map((n) => byName.get(n.toLowerCase())).filter(Boolean).slice(0, 5),
  }));
  await db.from("scenes").insert(rows as never);
  await db.from("projects").update({ story, script: script as never, status: "scripted", title: project.title || script.title } as never).eq("id", id);
  return json(await projectBundle(user.id, id));
});
