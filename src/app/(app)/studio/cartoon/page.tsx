import { requirePageUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/ui";
import { ProjectList } from "./project-list";

export const metadata = { title: "Cartoon Studio" };

export default async function Page() {
  const user = await requirePageUser("/studio/cartoon");
  const { data } = await adminClient().from("projects").select("id, title, story, aspect_ratio, status, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false });
  return (
    <div>
      <PageHeader title="Cartoon Studio" subtitle="Turn a story into a fully animated short film — script, storyboard, animation, voices and music." />
      <ProjectList initial={(data ?? []) as { id: string; title: string; story: string | null; aspect_ratio: string; status: string; updated_at: string }[]} />
    </div>
  );
}
