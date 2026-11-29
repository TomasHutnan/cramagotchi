import { redirect } from "next/navigation";
import { CheckIcon, SchoolIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Header, HeaderActions } from "@/components/ui/Header";
import { t } from "@/lib/i18n";
import { getDb } from "@/server/db";
import { getNavView, topicCardRows, type CardRow } from "@/server/homeView";
import { getCurrentCat } from "@/server/session";
import { MoreTopics } from "./MoreTopics";

export const dynamic = "force-dynamic";

function Row({ row }: { row: CardRow }) {
  const s = t();
  const strong = row.kind === "exam" || row.status === "current";
  const circle =
    row.kind === "exam" || row.status === "current"
      ? "bg-primary text-primary-text"
      : row.status === "passed"
        ? "bg-done-circle text-primary-side"
        : "bg-locked-circle text-text-muted";
  return (
    <li className="relative flex items-center gap-4 py-2.5" data-testid="topic-row" data-status={row.kind === "exam" ? "exam" : row.status}>
      <span className={`relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full text-xl font-black ${circle}`}>
        {row.kind === "exam" ? <SchoolIcon className="size-6" /> : row.status === "passed" ? <CheckIcon className="size-6" /> : row.order}
      </span>
      <span className={`text-xl leading-tight font-extrabold ${strong ? "text-text" : "text-text-muted"}`}>
        {row.kind === "exam" ? s.finalExam : row.name}
      </span>
    </li>
  );
}

export default async function TopicsPage() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const s = t();
  const view = getNavView(getDb(), cat);
  const rows = topicCardRows(view.steps);

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Header backHref="/home" catName={view.catName} progress={view.progress} right={<HeaderActions streak={view.streak} />} />
      <div className="stage-bg flex min-h-0 flex-1 flex-col gap-10 overflow-y-auto px-7 pt-9 pb-8">
        <article className="overflow-hidden rounded-[28px] bg-card-body shadow-[0_4px_0_rgb(0_0_0/0.06)]" data-testid="topic-card">
          <header className="flex items-center justify-between bg-card-head px-6 py-4">
            <h2 className="text-2xl font-black text-card-title uppercase">{view.topicTitle}</h2>
            <span className="text-lg font-extrabold text-card-title">{s.subjects[view.subject] ?? view.subject}</span>
          </header>
          <div className="px-6 pt-3 pb-6">
            <ol className="relative mb-5">
              <span aria-hidden className="absolute top-0 bottom-0 left-[20px] w-1 rounded-full bg-done-circle" />
              {rows.map((row, i) => (
                <Row key={i} row={row} />
              ))}
            </ol>
            <Button href={view.examUnlocked ? "/exam" : "/path"} block>
              {s.topicStart}
            </Button>
          </div>
        </article>
        <MoreTopics />
      </div>
    </main>
  );
}
