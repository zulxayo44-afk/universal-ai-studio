import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { withUrls, type Generation } from "@/lib/jobs";

export type Project = {
  id: string; user_id: string; title: string; story: string | null; style: string | null; aspect_ratio: string;
  script: unknown; music_generation_id: string | null; export_generation_id: string | null; status: string; updated_at: string;
};
export type Scene = {
  id: string; project_id: string; user_id: string; position: number; title: string | null; description: string | null;
  camera: string | null; duration_seconds: number; dialogue: { character: string; line: string; voice_id?: string }[];
  character_ids: string[]; image_generation_id: string | null; video_generation_id: string | null; audio_generation_id: string | null;
};

export async function getOwnedProject(userId: string, id: string) {
  const { data } = await adminClient().from("projects").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!data) throw new HttpError(404, "Project not found.");
  return data as Project;
}

export async function getScenes(projectId: string) {
  const { data } = await adminClient().from("scenes").select("*").eq("project_id", projectId).order("position");
  return (data ?? []) as Scene[];
}

/** Project + scenes + every linked generation (with signed URLs) for the editor. */
export async function projectBundle(userId: string, id: string) {
  const project = await getOwnedProject(userId, id);
  const scenes = await getScenes(id);
  const genIds = [
    ...scenes.flatMap((s) => [s.image_generation_id, s.video_generation_id, s.audio_generation_id]),
    project.music_generation_id,
    project.export_generation_id,
  ].filter(Boolean) as string[];
  let gens: Record<string, unknown> = {};
  if (genIds.length) {
    const { data } = await adminClient().from("generations").select("id, kind, operation, status, progress, outputs, error, cost_credits, created_at").in("id", genIds).eq("user_id", userId);
    const rows = await withUrls((data ?? []) as Generation[]);
    gens = Object.fromEntries(rows.map((g) => [g.id, g]));
  }
  return { project, scenes, generations: gens };
}
