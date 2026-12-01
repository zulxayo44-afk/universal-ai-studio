import { handle, json, HttpError } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { priceFor } from "@/lib/pricing-server";
import { getObject } from "@/lib/storage";
import { renderMovie, exportSize } from "@/lib/media";
import { createGeneration, runSync, publicGeneration } from "@/lib/jobs";
import { getOwnedProject, getScenes } from "@/lib/projects";

export const runtime = "nodejs";
export const maxDuration = 300; // Vercel Hobby limit

type Ctx = { params: Promise<{ id: string }> };
type G = { id: string; status: string; outputs: { path: string }[] };

/** Render the timeline into one MP4 (scene clips + dialogue + music) with ffmpeg. */
export const POST = handle(async (_req: Request, { params }: Ctx) => {
  const user = await requireApiUser();
  const { id } = await params;
  const project = await getOwnedProject(user.id, id);
  const scenes = await getScenes(id);
  const db = adminClient();

  const ids = [...scenes.flatMap((s) => [s.video_generation_id, s.audio_generation_id]), project.music_generation_id].filter(Boolean) as string[];
  const { data } = ids.length ? await db.from("generations").select("id, status, outputs").in("id", ids).eq("user_id", user.id) : { data: [] };
  const gens = new Map(((data ?? []) as G[]).map((g) => [g.id, g]));
  const ready = (gid: string | null) => (gid && gens.get(gid)?.status === "succeeded" ? gens.get(gid)!.outputs[0]?.path : undefined);

  const clips = scenes.map((s) => ({ scene: s, video: ready(s.video_generation_id), audio: ready(s.audio_generation_id) }));
  const missing = clips.filter((c) => !c.video).map((c) => c.scene.position + 1);
  if (missing.length) throw new HttpError(400, `Animate every scene before exporting. Missing: scene ${missing.join(", ")}.`);

  const cost = await priceFor("export", {});
  const gen = await createGeneration({
    userId: user.id, kind: "video", operation: "export", provider: "ffmpeg", model: "ffmpeg",
    prompt: project.title, params: { scenes: scenes.length }, projectId: id, cost,
  });
  await db.from("projects").update({ export_generation_id: gen.id, status: "exporting" } as never).eq("id", id);

  const musicPath = ready(project.music_generation_id);
  await runSync(gen, async () => {
    const parts = [];
    for (const c of clips) {
      parts.push({ video: (await getObject(c.video!)).buffer, audio: c.audio ? (await getObject(c.audio)).buffer : null });
    }
    const music = musicPath ? (await getObject(musicPath)).buffer : null;
    const out = await renderMovie({ scenes: parts, music, ...exportSize(project.aspect_ratio) });
    await db.from("projects").update({ status: "exported" } as never).eq("id", id);
    return { outputs: [{ buffer: out, mime: "video/mp4" }] };
  }, { route: "/api/projects/export" });

  return json({ generation: publicGeneration(gen) }, 202);
});
