import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { withUrls, publicGeneration, type Generation } from "@/lib/jobs";

export const GET = handle(async (req: Request) => {
  const user = await requireApiUser();
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind");
  const saved = url.searchParams.get("saved") === "1";
  const projectId = url.searchParams.get("project");
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 40), 100);
  const before = url.searchParams.get("before");

  let q = adminClient().from("generations").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(limit);
  if (kind && ["image", "video", "audio", "text"].includes(kind)) q = q.eq("kind", kind);
  if (saved) q = q.eq("saved", true);
  if (projectId) q = q.eq("project_id", projectId);
  if (before) q = q.lt("created_at", before);
  const { data } = await q;
  const rows = await withUrls(((data ?? []) as Generation[]).map(publicGeneration) as Generation[]);
  return json({ generations: rows });
});
