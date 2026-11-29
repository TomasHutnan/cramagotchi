import Link from "next/link";
import { redirect } from "next/navigation";
import { LockIcon } from "@/components/icons";
import { Header, HeaderActions, ProgressBar } from "@/components/ui/Header";
import { t } from "@/lib/i18n";
import { getDb } from "@/server/db";
import { getNavView } from "@/server/homeView";
import { subjectsView, type SubjectView } from "@/server/progressView";
import { getCurrentCat } from "@/server/session";

export const dynamic = "force-dynamic";

function SubjectCard({ subject }: { subject: SubjectView }) {
  const s = t();
  const body = (
    <>
      <header className="flex items-center justify-between gap-3 bg-card-head px-6 py-4">
        <h2 className="min-w-0 truncate text-2xl font-black text-card-title uppercase">{subject.name}</h2>
        {subject.locked ? (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-locked-circle px-3 py-1 text-sm font-black text-text-muted uppercase">
            <LockIcon className="size-4" />
            {s.comingSoon}
          </span>
        ) : (
          subject.badge && <span className="shrink-0 rounded-full bg-white px-3 py-1 text-sm font-black text-card-title">{subject.badge}</span>
        )}
      </header>
      {!subject.locked && (
        <div className="flex flex-col gap-3 px-6 pt-4 pb-5">
          <span className="text-lg font-extrabold text-text">{s.openTopics(subject.openTopics)}</span>
          <ProgressBar value={subject.progress} />
        </div>
      )}
    </>
  );
  const cls = "block overflow-hidden rounded-[28px] bg-card-body shadow-[0_4px_0_rgb(0_0_0/0.06)]";
  return subject.locked ? (
    <article className={`${cls} opacity-60`} aria-disabled data-testid="subject-card" data-locked>
      {body}
    </article>
  ) : (
    <Link href={`/subjects/${subject.id}`} className={`${cls} active:translate-y-0.5`} data-testid="subject-card">
      {body}
    </Link>
  );
}

/** Predmety: one card per subject; locked subjects are greyed and marked "Čoskoro". */
export default async function SubjectsPage() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const db = getDb();
  const nav = getNavView(db, cat);
  const subjects = subjectsView(db, cat.id);
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Header backHref="/home" catName={nav.catName} progress={nav.progress} right={<HeaderActions streak={nav.streak} />} />
      <div className="stage-bg flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-7 pt-8 pb-8">
        <h1 className="text-3xl font-black text-white uppercase drop-shadow-[0_2px_0_rgb(0_0_0/0.15)]">{t().subjectsTitle}</h1>
        {subjects.map((subject) => (
          <SubjectCard key={subject.id} subject={subject} />
        ))}
      </div>
    </main>
  );
}
