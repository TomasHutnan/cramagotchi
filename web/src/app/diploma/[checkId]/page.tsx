import { notFound, redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { diplomaView } from "@/server/diplomaView";
import { getCurrentCat } from "@/server/session";
import { DiplomaCard } from "./DiplomaCard";

export const dynamic = "force-dynamic";

/** Screen 7: the diploma of a final exam. Other check ids (quick checks) give 404. */
export default async function DiplomaPage({ params }: { params: Promise<{ checkId: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { checkId } = await params;
  const view = diplomaView(getDb(), checkId);
  if (!view || view.catId !== cat.id) notFound();
  return <DiplomaCard view={view} />;
}
