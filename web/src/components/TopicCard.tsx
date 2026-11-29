import { CheckIcon, LockIcon, SchoolIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { t } from "@/lib/i18n";
import type { CardRow } from "@/server/homeView";

function Row({ row }: { row: CardRow }) {
  const s = t();
  const strong = row.kind === "exam" || row.status === "current";
  const circle =
    row.kind === "exam" || row.status === "current"
      ? "bg-primary text-primary-text"
      : row.status === "passed"
        ? "bg-done-circle text-primary-side"
        : row.status === "done"
          ? "bg-stage-horizon text-card-title"
          : "bg-locked-circle text-text-muted";
  return (
    <li className="relative flex items-center gap-4 py-2.5" data-testid="topic-row" data-status={row.kind === "exam" ? "exam" : row.status}>
      <span className={`relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full text-xl font-black ${circle}`}>
        {row.kind === "exam" ? (
          <SchoolIcon className="size-6" />
        ) : row.status === "passed" ? (
          <CheckIcon className="size-6" />
        ) : row.status === "done" ? (
          "!"
        ) : (
          row.order
        )}
      </span>
      <span className={`text-xl leading-tight font-extrabold ${strong ? "text-text" : "text-text-muted"}`}>{row.kind === "exam" ? s.finalExam : row.name}</span>
    </li>
  );
}

/** The topic card (design/screens/topics.png): head with title and subject, three rows on a rail, "ŠTART". */
export function TopicCard({
  title,
  subject,
  rows,
  startHref,
  grade,
  locked = false,
}: {
  title: string;
  subject: string;
  rows: CardRow[];
  startHref: string;
  /** The best exam grade, as a badge in the head. */
  grade?: { value: number; word: string } | null;
  locked?: boolean;
}) {
  const s = t();
  return (
    <article className={`overflow-hidden rounded-[28px] bg-card-body shadow-[0_4px_0_rgb(0_0_0/0.06)] ${locked ? "opacity-60" : ""}`} data-testid="topic-card">
      <header className="flex items-center justify-between gap-3 bg-card-head px-6 py-4">
        <h2 className="min-w-0 truncate text-2xl font-black text-card-title uppercase">{title}</h2>
        {grade ? (
          <span className="shrink-0 rounded-full bg-white px-3 py-1 text-base font-black text-card-title" data-testid="grade-badge">
            {s.gradeBadge(grade.value)}
          </span>
        ) : (
          <span className="shrink-0 text-lg font-extrabold text-card-title">{subject}</span>
        )}
      </header>
      <div className="px-6 pt-3 pb-6">
        <ol className="relative mb-5">
          <span aria-hidden className="absolute top-0 bottom-0 left-[20px] w-1 rounded-full bg-done-circle" />
          {rows.map((row, i) => (
            <Row key={i} row={row} />
          ))}
        </ol>
        {locked ? (
          <Button block disabled icon={<LockIcon className="size-6" />}>
            {s.locked}
          </Button>
        ) : (
          <Button href={startHref} block data-testid="topic-start">
            {s.topicStart}
          </Button>
        )}
      </div>
    </article>
  );
}

/** A greyed coming-soon topic: a lock until the topic before it has a finished exam, then "Čoskoro". */
export function ComingSoonCard({ name, locked }: { name: string; locked: boolean }) {
  const s = t();
  return (
    <article className="flex items-center justify-between rounded-[28px] border-2 border-locked-circle bg-card-body/60 px-6 py-5 opacity-60" aria-disabled data-testid="coming-soon">
      <span className="text-xl font-extrabold text-text-muted uppercase">{name}</span>
      {locked ? (
       <LockIcon className="size-7 text-text-muted" />
      ) : (
        <span className="rounded-full bg-locked-circle px-3 py-1 text-sm font-black text-text-muted uppercase">{s.comingSoon}</span>
      )}
    </article>
  );
}
