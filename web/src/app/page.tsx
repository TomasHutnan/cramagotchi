import fs from "node:fs";
import path from "node:path";
import { redirect } from "next/navigation";
import { getCurrentCat } from "@/server/session";
import { NameCat } from "./NameCat";

export const dynamic = "force-dynamic";

/** Screen 1, or straight to Home when this browser already has a cat. */
export default async function Home() {
  if (await getCurrentCat()) redirect("/home");
  // A locked pet shows its art when `public/pets/<id>.png` exists, else a "?" placeholder.
  const petArt = ["drak", "vydra", "sova"].filter((id) => fs.existsSync(path.join(process.cwd(), "public", "pets", `${id}.png`)));
  return <NameCat petArt={petArt} />;
}
