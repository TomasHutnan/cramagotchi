import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { getNotebook } from "@/server/notebookView";
import { getCurrentCat } from "@/server/session";
import { NotebookScreen } from "./NotebookScreen";

export const dynamic = "force-dynamic";

export default async function NotebookPage() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  return <NotebookScreen catName={cat.name} pages={getNotebook(getDb(), cat.id)} />;
}
