import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Cat } from "@/components/Cat";
import { BackIcon } from "@/components/icons";
import { t } from "@/lib/i18n";
import { findTopic } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { getNavView } from "@/server/homeView";
import { getCurrentCat } from "@/server/session";
import { ExamStart } from "../ExamStart";

export const dynamic = "force-dynamic";

/** The exam hall: the classroom, the cat on the floor shadow (about 52% x, 64% y), the card, and "ŠTART". */
export default async function ExamPage({ params }: { params: Promise<{ topicId: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const { topicId } = await params;
  const topic = findTopic(topicId);
  if (!topic) notFound();
  const s = t();
  const view = getNavView(getDb(), cat, topic.id);

  return (
    <main
      className="relative flex min-h-0 flex-1 flex-col bg-[#5b4632] bg-cover bg-center"
      style={{ backgroundImage: "url(/bg/exam-hall.png)" }}
      data-testid="exam-hall"
    >
      <div className="pointer-events-none absolute" style={{ left: "52%", top: "64%", transform: "translate(-50%, -94%)" }}>
        <Cat expression="idle" size={330} preload />
      </div>

      <div className="relative z-10 flex items-start gap-2 px-4 pt-4">
        <Link href={`/path/${topic.id}`} aria-label={s.back} className="flex size-12 shrink-0 items-center justify-center rounded-full bg-sheet/90 text-name shadow active:bg-sheet">
          <BackIcon className="size-8" />
        </Link>
        <section className="flex-1 rounded-[28px] bg-sheet px-5 py-4 shadow-[0_6px_20px_rgb(0_0_0/0.25)]">
          <h1 className="text-xl font-black tracking-wide text-card-title uppercase">{s.examHallTitle}</h1>
          <p className="mt-0.5 text-3xl leading-tight font-black text-outline">{view.topicTitle}</p>
          <p className="mt-2 text-lg leading-snug font-bold text-text" data-testid="exam-info">
            {s.examHallInfo(view.examQuestionCount, view.catName)}
          </p>
          {view.bestGrade && (
            <p className="mt-2 inline-block rounded-full bg-card-head px-3 py-1 text-base font-black text-card-title" data-testid="exam-best">
              {s.examBest(view.bestGrade.value, view.bestGrade.word)}
            </p>
          )}
        </section>
      </div>

      <div className="relative z-10 mt-auto px-6 pb-9">
        <ExamStart catId={view.catId} topicId={topic.id} unlocked={view.examUnlocked} retry={view.bestGrade !== null} />
      </div>
    </main>
  );
}
