import { requirePageUser } from "@/lib/auth";
import { studioData } from "@/lib/studio-data";
import { CharacterLibrary } from "./library";

export const metadata = { title: "Characters" };

export default async function Page() {
  await requirePageUser("/characters");
  return <CharacterLibrary data={await studioData()} />;
}
