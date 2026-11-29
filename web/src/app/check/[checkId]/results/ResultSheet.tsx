"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Cat } from "@/components/Cat";
import { CodeBlock } from "@/components/CodeBlock";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { BackIcon, CheckIcon } from "@/components/icons";
import { t } from "@/lib/i18n";
import type { CheckRow, CheckView } from "@/server/checkView";

const ROW_STYLE: Record<CheckRow["status"], string> = {
  correct: "border-primary-side",
  wrong: "border-wrong",
  unknown: "border-disabled-side",
};

function RowBadge({ status }: { status: CheckRow["status"] }) {
  const s = t();
  if (status === "correct")
    return (
      <span className="flex items-center gap-1 rounded-full bg-primary-side px-3 py-1 text-sm font-extrabold text-white">
        <CheckIcon className="size-4" /> {s.rowCorrect}
      </span>
    );
  if (status === "wrong") return <span className="rounded-full bg-wrong px-3 py-1 text-sm font-extrabold text-white">✗ {s.rowWrong}</span>;
  return <span className="rounded-full bg-disabled-side px-3 py-1 text-sm font-extrabold text-white">? {s.rowUnknown}</span>;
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
    <main className="relative flex min-h-0 flex-1 flex-col bg-sheet">
      <header className="flex shrink-0 items-center gap-2 bg-header px-3 py-3 shadow-[0_2px_0_rgb(0_0_0/0.06)]">
        <Link href={`/check/${view.id}`} aria-label={s.back} className="flex size-11 items-center justify-center rounded-full text-name active:bg-black/10">
          <BackIcon className="size-8" />
        </Link>
        <h1 className="flex-1 truncate text-2xl font-black text-name">{view.kind === "exam" ? view.title : s.resultsTitle}</h1>
        <span className="text-2xl font-black text-name">{s.score(view.score, view.total)}</span>
      </header>

      <ul className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-6">
        {view.rows.map((row, i) => (
          <li key={row.questionId}>
            <button
              type="button"
              disabled={row.status === "correct"}
              onClick={() => setOpen(row)}
              data-testid="result-row"
              data-status={row.status}
              className={`w-full rounded-[28px] border-4 bg-sheet px-4 py-4 text-left shadow-[0_4px_0_rgb(0_0_0/0.06)] ${ROW_STYLE[row.status]} ${row.status === "correct" ? "" : "active:translate-y-0.5"}`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-text-muted">{i + 1}.</span>
                <RowBadge status={row.status} />
              </div>
              <p className="text-lg leading-snug font-extrabold text-outline">{row.question}</p>
              {row.code && <CodeBlock code={row.code} className="mt-2" />}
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

      {view.kind === "step" && !view.passed && (
        // After a failed step check: fix the mistakes now, or go on (the next step is open anyway).
        <footer className="flex shrink-0 flex-col gap-3 border-t-2 border-black/5 px-4 pt-3 pb-4" data-testid="result-footer">
          <Button
            block
            onClick={() => setOpen(view.rows.find((r) => r.status === "wrong") ?? view.rows.find((r) => r.status === "unknown") ?? null)}
            data-testid="fix-mistakes"
          >
            {s.fixMistakes}
          </Button>
          <Button href={view.continueHref} variant="secondary" block data-testid="continue">
            {s.continueOn}
          </Button>
        </footer>
      )}

      <Sheet open={open !== null} onClose={() => !busy && setOpen(null)} testId="result-detail">
        {open && (
          <div className="flex flex-col gap-4">
            {open.status === "wrong" ? (
              <>
                <div className="flex items-center gap-3">
                  <Cat expression="sad" size={84} />
                  <p className="flex-1 rounded-[20px] border-2 border-outline bg-white px-4 py-3 text-lg leading-snug font-bold text-outline" data-testid="cat-line">
                    {open.line}
                  </p>
                </div>
                {open.chosen && (
                  <p className="text-base text-text">
                    {s.catChose} <span className="font-extrabold text-wrong line-through">{open.chosen.text}</span>
                  </p>
                )}
                <div className="rounded-[20px] border-4 border-wrong bg-wrong-bg px-5 py-4" data-testid="from-you">
                  <p className="text-xl font-black text-outline">{s.fromYou}</p>
                  {sources.map((src) => (
                    <p key={src} className="mt-2 text-[28px] leading-tight font-black text-outline">
                      &apos;{src}&apos;
                    </p>
                  ))}
                  <p className="mt-3 text-lg font-bold text-text">{s.believedLine}</p>
                </div>
                <Button block disabled={busy} onClick={() => void teachAgain(open)} data-testid="teach-again">
                  {s.teachAgain}
                </Button>
              </>
            ) : (
              <>
                <div className="flex flex-col items-center gap-2">
                  <Cat expression="shrug" size={120} />
                  <p className="text-center text-xl leading-snug font-extrabold text-text">{s.nobodyAnswered}</p>
                  <p className="text-center text-2xl leading-snug font-black text-outline" data-testid="nobody-taught">
                    {open.unknownAsk ?? open.conceptName}
                  </p>
                </div>
                {/* Reteach route: a skipped slot reopens, so the cat asks this question again. */}
                <Button block disabled={busy} onClick={() => void teachAgain(open)} data-testid="teach-me">
                  {s.teachMe}
                </Button>
              </>
            )}
            <button type="button" onClick={() => setOpen(null)} className="py-1 text-lg font-extrabold text-text-muted">
              {s.close}
            </button>
          </div>
        )}
      </Sheet>
    </main>
  );
}
