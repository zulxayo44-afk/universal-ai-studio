import { requirePageUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { HistoryGrid } from "./grid";

export const metadata = { title: "History & Library" };

export default async function Page() {
  await requirePageUser("/history");
  return (
    <div>
      <PageHeader title="History & Library" subtitle="Every generation, its status and cost. Save favourites to your library." />
      <HistoryGrid />
    </div>
  );
}
