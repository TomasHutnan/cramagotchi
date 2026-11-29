import { notFound, redirect } from "next/navigation";
import { getCheckView } from "@/server/checkView";
import { getDb } from "@/server/db";
import { getCurrentCat } from "@/server/session";
import { ResultSheet } from "./ResultSheet";

export const dynamic = "force-dynamic";

export default async function ResultsPage({ params }: { params: Promise<{ checkId: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { checkId } = await params;
  const view = getCheckView(getDb(), checkId);
  if (!view || view.catId !== cat.id) notFound();
  return <ResultSheet view={view} />;
}
