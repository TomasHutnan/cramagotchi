import { notFound, redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { getCurrentCat } from "@/server/session";
import { getShareView } from "@/server/shareView";
import { ShareCard } from "./ShareCard";

export const dynamic = "force-dynamic";

/** Screen 7: the share card of a final exam. Other check ids (quick checks) give 404. */
export default async function SharePage({ params }: { params: Promise<{ checkId: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { checkId } = await params;
  const view = getShareView(getDb(), checkId);
  if (!view || view.catId !== cat.id) notFound();
  return <ShareCard view={view} />;
}
