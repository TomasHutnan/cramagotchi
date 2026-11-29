import { redirect } from "next/navigation";
import { Header, HeaderActions } from "@/components/ui/Header";
import { getScreenLines } from "@/server/content/catLines";
import { getDb } from "@/server/db";
import { getNavView } from "@/server/homeView";
import { getCurrentCat } from "@/server/session";
import { formatDue, latestAssignmentForCat } from "@/server/teacher/assignments";
import { openSendBackStep } from "@/server/teacher/sendBack";
import { t } from "@/lib/i18n";
import { HomeScreen } from "./HomeScreen";

export const dynamic = "force-dynamic";

/** The newest assignment of the cat's class (TASK8 part 6): "Úloha: Fotosyntéza · do 4. 12." */
function assignmentLine(catId: string): string | null {
  // A teacher's send-back (TASK11 part 4) comes first, until the step check passes again.
  const step = openSendBackStep(getDb(), catId);
  if (step !== null) return `Úloha od učiteľky: oprav krok ${step}`;
  const a = latestAssignmentForCat(getDb(), catId);
  return a ? t().assignmentLine(a.topicTitle, formatDue(a.dueDate)) : null;
}

export default async function HomePage() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const view = getNavView(getDb(), cat);
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Header catName={view.catName} progress={view.progress} right={<HeaderActions streak={view.streak} />} />
      <HomeScreen
        homeLine={view.homeLine}
        petLines={getScreenLines().pet}
        assignment={assignmentLine(cat.id)}
        mood={view.mood}
        remindHref={view.remindHref}
      />
    </main>
  );
}
