import { requirePageUser } from "@/lib/auth";
import { studioData } from "@/lib/studio-data";
import { VideoStudio } from "./studio";

export const metadata = { title: "Video Studio" };

export default async function Page() {
  await requirePageUser("/studio/video");
  return <VideoStudio data={await studioData()} />;
}
