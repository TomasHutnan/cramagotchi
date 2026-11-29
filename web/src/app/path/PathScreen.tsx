"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Cat } from "@/components/Cat";
import { CheckIcon, LockIcon, SchoolIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { t } from "@/lib/i18n";
import type { NavStep } from "@/server/homeView";

// Gentle zigzag, like a trail (px from the center).
const OFFSETS = [0, 70, 100, 60, -10, -70, -90, -40];

/** A 3D disc: face ellipse 88 × 58 on a 10 px side (design/tokens.md). */
function Disc({
  face,
  side,
  width = 88,
  glow = false,
  children,
}: {
  face: string;
  side: string;
  width?: number;
  glow?: boolean;
  children?: React.ReactNode;
}) {
  const h = Math.round((width * 58) / 88);
  return (
    <span className="relative block" style={{ width, height: h + 10 }}>
      {glow && <span aria-hidden className="absolute -inset-3 rounded-[50%] bg-primary/60 blur-md" />}
      <span aria-hidden className="absolute inset-x-0 bottom-0 rounded-[50%]" style={{ height: h, background: side }} />
      <span className="absolute inset-x-0 top-0 flex items-center justify-center rounded-[50%]" style={{ height: h, background: face }}>
        {children}
      </span>
    </span>
  );
}

export function PathScreen({ topicId, steps, examUnlocked }: { topicId: string; steps: NavStep[]; examUnlocked: boolean }) {
  const s = t();
  const [open, setOpen] = useState<string | null>(null);
  const [shaking, setShaking] = useState<string | null>(null);
  const currentRef = useRef<HTMLLIElement>(null);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "center" });
    return () => {
      if (shakeTimer.current) clearTimeout(shakeTimer.current);
    };
  }, []);

  function shake(id: string) {
    setOpen(null);
    setShaking(null);
    // Next frame, so a second tap replays the shake.
    requestAnimationFrame(() => setShaking(id));
    if (shakeTimer.current) clearTimeout(shakeTimer.current);
    shakeTimer.current = setTimeout(() => setShaking(null), 300);
  }

  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto" data-testid="path-scroll">
      {open && <button type="button" aria-label={s.close} className="fixed inset-0 z-20 cursor-default" onClick={() => setOpen(null)} />}
      <ol className="flex flex-col gap-10 pt-16 pb-10">
        {steps.map((step, i) => {
          const offset = OFFSETS[i % OFFSETS.length];
          const isOpen = open === step.conceptId;
          const tappable = step.status !== "locked";
          return (
            <li
              key={step.conceptId}
              ref={step.status === "current" ? currentRef : undefined}
              className={`relative flex justify-center ${isOpen ? "z-30" : ""} ${step.status === "current" ? "pt-20" : ""}`}
              data-status={step.status}
              data-testid="step"
            >
              <button
                type="button"
                aria-label={`${s.stepKicker(step.order)}: ${step.name}`}
                aria-expanded={tappable ? isOpen : undefined}
                onClick={() => (tappable ? setOpen(isOpen ? null : step.conceptId) : shake(step.conceptId))}
                className="relative"
                style={{ transform: `translateX(${offset}px)` }}
              >
                <span className={`relative block ${shaking === step.conceptId ? "shake" : ""}`}>
                {step.freshness === "forgotten" && (
                  <span
                    className="absolute -top-3 -right-4 z-20 rounded-full border-2 border-outline bg-white px-1.5 text-sm leading-tight font-black text-outline italic"
                    data-testid="zzz"
                    aria-label={s.forgottenLabel}
                  >
                    zzz
                  </span>
                )}
                {step.status === "current" && (
                  <span className="pointer-events-none absolute bottom-[26px] left-1/2 z-10 -translate-x-1/2">
                    <Cat variant="path" size={110} />
                  </span>
                )}
                {step.status === "passed" ? (
                  <Disc face="var(--primary)" side="var(--primary-side)">
                    <CheckIcon className="size-9 text-primary-side" />
                  </Disc>
                ) : step.status === "done" ? (
                  // Checked with errors: orange, with a "!".
                  <Disc face="var(--stage-horizon)" side="var(--card-title)">
                    <span className="text-4xl leading-none font-black text-card-title" data-testid="done-mark">
                      !
                    </span>
                  </Disc>
                ) : step.status === "current" ? (
                  <Disc face="var(--primary)" side="var(--primary-side)" glow />
                ) : (
                  <Disc face="var(--locked-face)" side="var(--locked-side)">
                    <LockIcon className="size-7 text-locked-side" />
                  </Disc>
                )}
                </span>
              </button>
              {isOpen && (
                <div className="pop-in absolute top-full right-5 left-5 z-30 mt-4" data-testid="step-popover">
                  <span
                    aria-hidden
                    className="absolute -top-2 size-5 -translate-x-1/2 rotate-45 bg-sheet"
                    style={{ left: `calc(50% + ${offset}px)` }}
                  />
                  <div className="relative rounded-[28px] bg-sheet px-6 pt-5 pb-6 shadow-[0_8px_24px_rgb(0_0_0/0.18)]">
                    <p className="text-sm font-black tracking-wider text-text-muted uppercase">{s.stepKicker(step.order)}</p>
                    <h2 className="mt-1 text-2xl leading-tight font-black text-outline">{step.name}</h2>
                    {step.goal && <p className="mt-2 text-lg leading-snug font-bold text-text">{step.goal}</p>}
                    <Button href={`/step/${step.conceptId}`} block className="mt-5">
                      {step.status === "current" ? s.teachStep : s.repeatStep}
                    </Button>
                    {step.status === "done" && step.latestCheckId && (
                      <Button href={`/check/${step.latestCheckId}/results`} variant="secondary" block className="mt-3" data-testid="popover-mistakes">
                        {s.seeMistakes}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
        <li className="flex justify-center pt-4" data-testid="exam-node" data-unlocked={examUnlocked}>
          {examUnlocked ? (
            <Link href={`/exam/${topicId}`} aria-label={s.finalExam}>
              <Disc face="var(--exam-face)" side="var(--exam-side)" width={110}>
                <SchoolIcon className="size-10 text-exam-side" />
              </Disc>
            </Link>
          ) : (
            <button
              type="button"
              aria-label={s.finalExam}
              aria-disabled
              onClick={() => shake("exam")}
              className={shaking === "exam" ? "shake" : ""}
            >
              <Disc face="var(--exam-face)" side="var(--exam-side)" width={110}>
                <SchoolIcon className="size-10 text-exam-side" />
              </Disc>
            </button>
          )}
        </li>
      </ol>
    </div>
  );
}
