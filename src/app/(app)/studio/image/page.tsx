import { requirePageUser } from "@/lib/auth";
import { studioData } from "@/lib/studio-data";
import { ImageStudio } from "./studio";

export const metadata = { title: "Image Studio" };

export default async function Page() {
  await requirePageUser("/studio/image");
  return <ImageStudio data={await studioData()} />;
}
