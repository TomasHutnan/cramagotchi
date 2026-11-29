import { notFound, redirect } from "next/navigation";
import { findStep } from "@/server/content/topics";
import { getDb } from "@/server/db";
import * as repo from "@/server/db/repo";
import { getCurrentCat } from "@/server/session";
import { CheckRunner } from "./CheckRunner";

export const dynamic = "force-dynamic";

/** "Otestuj ma!" lands here: the cat writes the test, then the graded paper opens. */
export default async function CheckPage({ params }: { params: Promise<{ conceptId: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { conceptId } = await params;
  if (!findStep(conceptId)?.step) notFound();
  const status = repo.getStepProgress(getDb(), cat.id, conceptId)?.status;
  if (status !== "current" && status !== "passed" && status !== "done") redirect("/path");
  return <CheckRunner catId={cat.id} catName={cat.name} conceptId={conceptId} />;
}
