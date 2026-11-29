"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Cat } from "@/components/Cat";
import { BackIcon, CheckIcon } from "@/components/icons";
import { t } from "@/lib/i18n";
import type { CheckRow, CheckView } from "@/server/checkView";

const ROW_STYLE: Record<CheckRow["status"], string> = {
  correct: "border-emerald-600 bg-emerald-50",
  wrong: "border-red-600 bg-red-50",
  unknown: "border-stone-400 bg-stone-100",
};

function RowBadge({ status }: { status: CheckRow["status"] }) {
  const s = t();
  if (status === "correct")
    return (
      <span className="flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-sm font-bold text-white">
        <CheckIcon className="size-4" /> {s.rowCorrect}
      </span>
    );
  if (status === "wrong") return <span className="rounded-full bg-red-600 px-3 py-1 text-sm font-bold text-white">✗ {s.rowWrong}</span>;
  return <span className="rounded-full bg-stone-500 px-3 py-1 text-sm font-bold text-white">? {s.rowUnknown}</span>;
}

export function ResultSheet({ view }: { view: CheckView }) {
  const s = t();
  const router = useRouter();
  const [open, setOpen] = useState<CheckRow | null>(null);
  const [busy, setBusy] = useState(false);

  async function teachAgain(row: CheckRow) {
    setBusy(true);
    const res = await fetch(`/api/cats/${view.catId}/reteach`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ checkId: view.id, questionId: row.questionId }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { href?: string } | null;
    if (body?.href) router.push(body.href);
    else setBusy(false);
  }

  // One original message can be behind several cited notes; show each message once.
  const sources = open ? [...new Map(open.cited.map((c) => [c.sourceMessageId, c.sourceText])).values()] : [];

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-2 px-3 py-3">
        <Link href={`/check/${view.id}`} aria-label={s.back} className="flex size-12 items-center justify-center rounded-full active:bg-black/5">
          <BackIcon className="size-8" />
        </Link>
        <h1 className="flex-1 text-2xl font-extrabold">{view.kind === "exam" ? view.title : s.resultsTitle}</h1>
        <span className="text-2xl font-black">{s.score(view.score, view.total)}</span>
      </header>

      <ul className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-6">
        {view.rows.map((row, i) => (
          <li key={row.questionId}>
            <button
              type="button"
              disabled={row.status === "correct"}
              onClick={() => setOpen(row)}
              data-testid="result-row"
              data-status={row.status}
              className={`w-full rounded-2xl border-4 px-4 py-4 text-left ${ROW_STYLE[row.status]} ${row.status === "correct" ? "" : "active:translate-y-0.5"}`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-stone-500">{i + 1}.</span>
                <RowBadge status={row.status} />
              </div>
              <p className="text-lg leading-snug font-semibold">{row.question}</p>
              {row.thanks && (
                <p className="mt-1 text-sm text-stone-500" data-testid="thanks">
                  {s.thanksTo(row.thanks)}
                </p>
              )}
              {row.debugKey && <p className="text-xs text-stone-400" data-testid="debug-key">key: {row.debugKey}</p>}
              {row.status === "unknown" && (
                <p className="mt-1 text-base text-stone-600" data-testid="nobody-answered">
                  {s.nobodyAnswered} {row.unknownAsk ?? row.conceptName}
                </p>
              )}
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/45" role="dialog" aria-modal onClick={() => !busy && setOpen(null)}>
          <div className="sheet-up flex max-h-[90%] flex-col gap-4 overflow-y-auto rounded-t-3xl bg-white px-6 pt-4 pb-8" onClick={(e) => e.stopPropagation()} data-testid="result-detail">
            <span className="mx-auto h-1.5 w-12 rounded-full bg-stone-300" aria-hidden />
            {open.status === "wrong" ? (
              <>
                <div className="flex items-center gap-3">
                  <Cat expression="sad" size={84} />
                  <p className="flex-1 rounded-2xl border-2 border-foreground bg-white px-4 py-3 text-lg leading-snug font-medium" data-testid="cat-line">
                    {open.line}
                  </p>
                </div>
                {open.chosen && (
                  <p className="text-base text-stone-600">
                    {s.catChose} <span className="font-semibold text-red-700 line-through">{open.chosen.text}</span>
                  </p>
                )}
                <div className="rounded-2xl border-4 border-red-600 bg-red-50 px-5 py-4" data-testid="from-you">
                  <p className="text-xl font-extrabold">{s.fromYou}</p>
                  {sources.map((src) => (
                    <p key={src} className="mt-2 text-3xl leading-tight font-black">
                      &apos;{src}&apos;
                    </p>
                  ))}
                  <p className="mt-3 text-lg font-semibold text-stone-600">{s.believedLine}</p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void teachAgain(open)}
                  className="rounded-2xl border-4 border-foreground bg-accent py-4 text-2xl font-extrabold text-white shadow-[0_5px_0_0_var(--foreground)] active:translate-y-1 active:shadow-none disabled:opacity-50"
                >
                  {s.teachAgain}
                </button>
              </>
            ) : (
              <>
                <div className="flex flex-col items-center gap-2">
                  <Cat expression="shrug" size={120} />
                  <p className="text-center text-xl leading-snug font-bold text-stone-600">{s.nobodyAnswered}</p>
                  <p className="text-center text-2xl leading-snug font-extrabold" data-testid="nobody-taught">
                    {open.unknownAsk ?? open.conceptName}
                  </p>
                </div>
                {/* Reteach route: a skipped slot reopens, so the cat asks this question again. */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void teachAgain(open)}
                  className="rounded-2xl border-4 border-foreground bg-accent py-4 text-center text-2xl font-extrabold text-white shadow-[0_5px_0_0_var(--foreground)] disabled:opacity-50"
                >
                  {s.teachMe}
                </button>
              </>
            )}
            <button type="button" onClick={() => setOpen(null)} className="py-1 text-lg font-bold text-stone-500">
              {s.close}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
