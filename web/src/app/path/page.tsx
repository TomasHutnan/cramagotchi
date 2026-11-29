import { redirect } from "next/navigation";
import { Header, HeaderActions } from "@/components/ui/Header";
import { getDb } from "@/server/db";
import { getNavView } from "@/server/homeView";
import { getCurrentCat } from "@/server/session";
import { PathScreen } from "./PathScreen";

export const dynamic = "force-dynamic";

export default async function PathPage() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const view = getNavView(getDb(), cat);

  return (
    <main className="stage-bg flex min-h-0 flex-1 flex-col">
      <Header backHref="/topics" title={view.topicTitle} right={<HeaderActions streak={view.streak} />} />
      <PathScreen steps={view.steps} examUnlocked={view.examUnlocked} />
    </main>
  );
}
