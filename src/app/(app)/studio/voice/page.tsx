import { requirePageUser } from "@/lib/auth";
import { studioData } from "@/lib/studio-data";
import { VoiceStudio } from "./studio";

export const metadata = { title: "Voice Studio" };

export default async function Page() {
  await requirePageUser("/studio/voice");
  return <VoiceStudio data={await studioData()} />;
}
