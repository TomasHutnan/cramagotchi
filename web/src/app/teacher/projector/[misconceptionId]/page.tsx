import { notFound } from "next/navigation";
import { getDb } from "@/server/db";
import { teacherClassId } from "@/server/teacher/current";
import { projectorView } from "@/server/teacher/projector";
import { Projector } from "./Projector";

export const dynamic = "force-dynamic";

export default async function ProjectorPage({ params }: { params: Promise<{ misconceptionId: string }> }) {
  const { misconceptionId } = await params;
  const view = projectorView(getDb(), await teacherClassId(), decodeURIComponent(misconceptionId));
  if (!view) notFound();
  return <Projector view={view} />;
}
