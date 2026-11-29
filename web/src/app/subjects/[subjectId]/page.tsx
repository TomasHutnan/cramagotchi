import { notFound, redirect } from "next/navigation";
import { ComingSoonCard, TopicCard } from "@/components/TopicCard";
import { Header, HeaderActions } from "@/components/ui/Header";
import { t } from "@/lib/i18n";
import { getDb } from "@/server/db";
import { gradeWord } from "@/server/game/grade";
import { getNavView, topicCardRows } from "@/server/homeView";
import { subjectsView } from "@/server/progressView";
import { getCurrentCat } from "@/server/session";

export const dynamic = "force-dynamic";

/** Témy: the subject's topic cards in order, then its coming-soon topics as greyed cards. */
export default async function TopicsOfSubjectPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { subjectId } = await params;
  const db = getDb();
  const subject = subjectsView(db, cat.id).find((x) => x.id === subjectId);
  if (!subject || subject.locked) notFound();
  const nav = getNavView(db, cat);
  // A coming-soon topic is locked until the last real topic of the subject has a finished exam.
  const lastHasExam = (subject.topics.at(-1)?.exam.attempts ?? 0) > 0;

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Header backHref="/subjects" catName={nav.catName} progress={nav.progress} right={<HeaderActions streak={nav.streak} />} />
      <div className="stage-bg flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-7 pt-8 pb-8">
        <h1 className="text-3xl font-black text-white uppercase drop-shadow-[0_2px_0_rgb(0_0_0/0.15)]">
          {t().topicsTitle} · {subject.name}
        </h1>
        {subject.topics.map((topic) => (
          <TopicCard
            key={topic.topicId}
            title={topic.title}
            subject={subject.name}
            rows={topicCardRows(topic.steps)}
            startHref={`/path/${topic.topicId}`}
            grade={topic.exam.bestGrade ? { value: topic.exam.bestGrade, word: gradeWord(topic.exam.bestGrade) } : null}
            locked={topic.status === "locked"}
          />
        ))}
        {subject.comingSoon.map((name) => (
          <ComingSoonCard key={name} name={name} locked={!lastHasExam} />
        ))}
      </div>
    </main>
  );
}
