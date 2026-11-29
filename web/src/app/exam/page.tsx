import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { currentTopicId } from "@/server/progressView";
import { getCurrentCat } from "@/server/session";

export const dynamic = "force-dynamic";

/** The old single-topic exam hall: goes to the exam hall of the current topic. */
export default async function ExamRedirect() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  redirect(`/exam/${currentTopicId(getDb(), cat.id) ?? "photosynthesis"}`);
}
