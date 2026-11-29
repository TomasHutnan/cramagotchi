"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Cat } from "@/components/Cat";
import { CodeBlock } from "@/components/CodeBlock";
import { CheckIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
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
      <span className="stamp flex size-14 items-center justify-center rounded-full border-4 border-primary-side text-primary-side" aria-label={t().rowCorrect}>
        <CheckIcon className="size-9" />
      </span>
    );
  if (status === "wrong")
    return (
      <span className="stamp flex size-14 items-center justify-center rounded-full border-4 border-wrong text-4xl font-black text-wrong" aria-label={t().rowWrong}>
        ✗
      </span>
    );
  return (
    <span className="stamp flex size-14 items-center justify-center rounded-full border-4 border-disabled-side text-3xl font-black text-disabled-side" aria-label={t().rowUnknown}>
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
    <Stage className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 px-4 pt-3">
        <Cat expression={expression} size={80} />
        <h1 className="rounded-[20px] border-2 border-outline bg-white px-4 py-2 text-xl leading-tight font-black text-outline">{view.title}</h1>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <ol className="paper flex flex-col gap-5 rounded-[20px] border-l-[14px] border-l-red-300 px-5 py-4 shadow-[0_8px_24px_rgb(0_0_0/0.22)]" data-testid="paper">
          {view.rows.map((row, i) => (
            <li key={row.questionId} className="flex items-start gap-3" data-testid="paper-row" data-status={row.status}>
              <div className="min-w-0 flex-1">
                <p className="text-base leading-snug font-extrabold text-outline">
                  {i + 1}. {row.question}
                </p>
                {row.code && <CodeBlock code={row.code} className="mt-2" />}
                <p className="hand text-[28px]" data-testid="paper-answer">
                  {row.chosen ? `${row.chosen.id}) ${row.chosen.text}` : s.unknownLine}
                </p>
                {row.thanks && i < stamped && (
                  <p className="text-sm text-text-muted" data-testid="thanks">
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
          <div className="pop-in mt-5 flex flex-col items-center gap-1 rounded-[28px] bg-sheet px-4 py-4 shadow-[0_6px_18px_rgb(0_0_0/0.15)]" data-testid="score">
            {view.grade ? (
              <>
                <span className="stamp text-6xl leading-none font-black text-card-title" data-testid="grade">
                  {s.gradeLabel(view.grade.value, view.grade.word)}
                </span>
                <span className="text-2xl font-black text-text-muted">{s.score(view.score, view.total)}</span>
              </>
            ) : (
              <span className={`stamp text-6xl font-black ${view.passed ? "text-primary-side" : "text-wrong"}`}>{s.score(view.score, view.total)}</span>
            )}
            <p className="text-xl font-extrabold text-outline" data-testid="verdict">
              {view.kind === "exam" ? s.examDoneLine : view.passed ? s.passedLine : s.failedLine}
            </p>
          </div>
        )}
      </div>

      <footer className="flex shrink-0 flex-col gap-3 px-4 pt-2 pb-4">
        {done && view.kind === "exam" && (
          <div className="pop-in flex flex-col gap-3" data-testid="exam-actions">
            <Button href={`/diploma/${view.id}`} block data-testid="diploma">
              {s.diploma}
            </Button>
            <Button href={`/check/${view.id}/results`} variant="secondary" block data-testid="see-mistakes">
              {s.seeMistakes}
            </Button>
          </div>
        )}
        {done &&
          view.kind !== "exam" &&
          (view.passed ? (
            <Button href={view.nextHref} block className="pop-in" data-testid="next-step">
              {s.nextStep}
            </Button>
          ) : (
            <Button href={`/check/${view.id}/results`} block className="pop-in" data-testid="see-mistakes">
              {s.seeMistakes}
            </Button>
          ))}
        <Link href={`/path/${view.topicId}`} className="py-1 text-center text-lg font-extrabold text-outline/70">
          {s.toPath}
        </Link>
      </footer>
    </Stage>
  );
}
