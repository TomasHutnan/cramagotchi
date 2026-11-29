import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { getNotebook } from "@/server/notebookView";
import { getCurrentCat } from "@/server/session";
import { NotebookScreen } from "./NotebookScreen";

export const dynamic = "force-dynamic";

/** `?step=c1` opens that step's page. */
export default async function NotebookPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { step } = await searchParams;
  return <NotebookScreen catName={cat.name} pages={getNotebook(getDb(), cat.id)} initialPage={step} />;
}
