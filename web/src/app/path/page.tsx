import { redirect } from "next/navigation";
import { getDb } from "@/server/db";
import { currentTopicId } from "@/server/progressView";
import { getCurrentCat } from "@/server/session";

export const dynamic = "force-dynamic";

/** The old single-topic path: goes to the path of the current topic. */
export default async function PathRedirect() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  redirect(`/path/${currentTopicId(getDb(), cat.id) ?? "photosynthesis"}`);
}
