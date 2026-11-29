import { notFound, redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { getCurrentCat } from "@/server/session";
import { getStepView } from "@/server/stepView";
import { TeachScreen } from "./TeachScreen";

export const dynamic = "force-dynamic";

export default async function StepPage({ params }: { params: Promise<{ conceptId: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { conceptId } = await params;
  const view = getStepView(getDb(), cat.id, conceptId);
  if (!view) notFound();
  if (view.status === "locked") redirect("/path");
  return <TeachScreen view={view} />;
}
