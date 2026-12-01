import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { projectBundle } from "@/lib/projects";
import { studioData } from "@/lib/studio-data";
import { CartoonEditor } from "./editor";

export const metadata = { title: "Cartoon project" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser(`/studio/cartoon/${id}`);
  const [bundle, data] = await Promise.all([projectBundle(user.id, id).catch(() => null), studioData()]);
  if (!bundle) notFound();
  return <CartoonEditor initial={JSON.parse(JSON.stringify(bundle))} data={data} />;
}
