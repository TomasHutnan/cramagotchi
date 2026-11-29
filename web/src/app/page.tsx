import { redirect } from "next/navigation";
import { getCurrentCat } from "@/server/session";
import { NameCat } from "./NameCat";

export const dynamic = "force-dynamic";

/** Screen 1, or straight to the path when this browser already has a cat. */
export default async function Home() {
  if (await getCurrentCat()) redirect("/path");
  return <NameCat />;
}
