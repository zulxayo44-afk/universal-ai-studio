import { requirePageUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { SettingsForms } from "./forms";

export const metadata = { title: "Settings" };

export default async function Settings() {
  await requirePageUser("/settings");
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" subtitle="Security and preferences." />
      <SettingsForms />
    </div>
  );
}
