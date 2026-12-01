import { handle, json } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { projectSchema } from "@/lib/validation";

export const GET = handle(async () => {
  const user = await requireApiUser();
  const { data } = await adminClient().from("projects").select("id, title, story, style, aspect_ratio, status, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false });
  return json({ projects: data ?? [] });
});

export const POST = handle(async (req: Request) => {
  const user = await requireApiUser();
  const body = projectSchema.parse(await req.json());
  const { data, error } = await adminClient().from("projects").insert({ ...body, user_id: user.id, type: "cartoon" } as never).select("*").single();
  if (error) throw new Error(error.message);
  return json({ project: data }, 201);
});
