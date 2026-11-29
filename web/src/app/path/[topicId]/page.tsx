import { notFound, redirect } from "next/navigation";
import { Header, HeaderActions } from "@/components/ui/Header";
import { findTopic } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { getNavView } from "@/server/homeView";
import { getCurrentCat } from "@/server/session";
import { PathScreen } from "../PathScreen";

export const dynamic = "force-dynamic";

export default async function PathPage({ params }: { params: Promise<{ topicId: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { topicId } = await params;
  const topic = findTopic(topicId);
  if (!topic) notFound();
  const view = getNavView(getDb(), cat, topic.id);

  return (
    <main className="stage-bg flex min-h-0 flex-1 flex-col">
      <Header backHref={`/subjects/${topic.subject}`} title={view.topicTitle} right={<HeaderActions streak={view.streak} />} />
      <PathScreen topicId={topic.id} steps={view.steps} examUnlocked={view.examUnlocked} />
    </main>
  );
}
