"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Cat } from "@/components/Cat";
import { CheckIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { t } from "@/lib/i18n";
import type { CheckView } from "@/server/checkView";

const STAMP_GAP_MS = 400;
const FIRST_STAMP_MS = 700;

/** A short red-pen "thunk" made with Web Audio, so no sound file is needed. Silently skipped if audio is blocked. */
function playStamp(ctx: AudioContext | null, good: boolean) {
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(good ? 220 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(good ? 90 : 60, now + 0.12);
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  } catch {
    // no sound, the stamp still lands
  }
}

function Stamp({ status }: { status: "correct" | "wrong" | "unknown" }) {
  if (status === "correct")
    return (
      <span className="stamp red-pen flex size-14 items-center justify-center rounded-full border-4 border-current" aria-label={t().rowCorrect}>
        <CheckIcon className="size-9" />
      </span>
    );
  if (status === "wrong")
    return (
      <span className="stamp red-pen flex size-14 items-center justify-center rounded-full border-4 border-current text-4xl font-black" aria-label={t().rowWrong}>
        ✗
      </span>
    );
  return (
    <span className="stamp flex size-14 items-center justify-center rounded-full border-4 border-stone-400 text-3xl font-black text-stone-400" aria-label={t().rowUnknown}>
      ?
    </span>
  );
}

export function GradedPaper({ view }: { view: CheckView }) {
  const s = t();
  const [stamped, setStamped] = useState(0);
  const done = stamped >= view.rows.length;

  useEffect(() => {
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext();
    } catch {
      ctx = null;
    }
    const timers = view.rows.map((row, i) =>
      setTimeout(() => {
        setStamped(i + 1);
        playStamp(ctx, row.status === "correct");
      }, FIRST_STAMP_MS + i * STAMP_GAP_MS),
    );
    return () => {
      timers.forEach(clearTimeout);
      void ctx?.close();
    };
  }, [view.rows]);

  const expression = !done ? "thinking" : view.passed ? "happy" : "sad";

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 px-4 pt-3">
        <Cat expression={expression} size={72} />
        <h1 className="text-xl leading-tight font-extrabold">
          {view.title}
        </h1>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <ol className="paper flex flex-col gap-5 rounded-lg border-l-[14px] border-l-red-300 px-5 py-4 shadow-[3px_4px_0_0_rgb(0_0_0/0.15)]" data-testid="paper">
          {view.rows.map((row, i) => (
            <li key={row.questionId} className="flex items-start gap-3" data-testid="paper-row" data-status={row.status}>
              <div className="min-w-0 flex-1">
                <p className="text-base leading-snug font-semibold">
                  {i + 1}. {row.question}
                </p>
                <p className="hand text-[28px]" data-testid="paper-answer">
                  {row.chosen ? `${row.chosen.id}) ${row.chosen.text}` : s.unknownLine}
                </p>
                {row.thanks && i < stamped && (
                  <p className="text-sm text-stone-500" data-testid="thanks">
                    {s.thanksTo(row.thanks)}
                  </p>
                )}
                {row.debugKey && <p className="text-xs text-stone-400" data-testid="debug-key">key: {row.debugKey}</p>}
              </div>
              <div className="flex size-14 shrink-0 items-center justify-center">{i < stamped && <Stamp status={row.status} />}</div>
            </li>
          ))}
        </ol>

        {done && (
          <div className="pop-in mt-6 flex flex-col items-center gap-2" data-testid="score">
            <span className={`stamp text-6xl font-black ${view.passed ? "text-emerald-600" : "red-pen"}`}>{s.score(view.score, view.total)}</span>
            <p className="text-xl font-bold" data-testid="verdict">
              {view.passed ? s.passedLine : s.failedLine}
            </p>
          </div>
        )}
      </div>

      <footer className="flex shrink-0 flex-col gap-2 border-t-4 border-foreground/10 p-4">
        {done && view.kind === "exam" && (
          // Final exam: share the card; "Pozri chyby" only when something is wrong or unknown.
          <div className="pop-in flex flex-col gap-2" data-testid="exam-actions">
            <Button href={`/share/${view.id}`} block data-testid="share">
              {s.share}
            </Button>
            {view.rows.some((r) => r.status !== "correct") && (
              <Button href={`/check/${view.id}/results`} variant="secondary" block data-testid="see-mistakes">
                {s.seeMistakes}
              </Button>
            )}
          </div>
        )}
        {done &&
          view.kind !== "exam" &&
          (view.passed ? (
            <Link
              href={view.nextHref}
              className="pop-in rounded-2xl border-4 border-foreground bg-emerald-400 py-4 text-center text-2xl font-extrabold shadow-[0_5px_0_0_var(--foreground)] active:translate-y-1 active:shadow-none"
            >
              {s.nextStep}
            </Link>
          ) : (
            <Link
              href={`/check/${view.id}/results`}
              className="pop-in rounded-2xl border-4 border-foreground bg-accent py-4 text-center text-2xl font-extrabold text-white shadow-[0_5px_0_0_var(--foreground)] active:translate-y-1 active:shadow-none"
            >
              {s.seeMistakes}
            </Link>
          ))}
        <Link href="/path" className="py-2 text-center text-lg font-bold text-stone-500">
          {s.toPath}
        </Link>
      </footer>
    </main>
  );
}
