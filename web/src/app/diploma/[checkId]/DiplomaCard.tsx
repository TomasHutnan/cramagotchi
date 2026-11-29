"use client";

import { toPng } from "html-to-image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Cat } from "@/components/Cat";
import { CheckIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
import { t } from "@/lib/i18n";
import type { DiplomaView } from "@/server/diplomaView";

/** A certificate on paper, on the orange stage. "ZDIEĽAŤ" renders it to PNG: the share sheet if files can be shared, else a download. */
export function DiplomaCard({ view }: { view: DiplomaView }) {
  const s = t();
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const failed = view.grade === 5;

  async function share() {
    if (!cardRef.current || busy) return;
    setBusy(true);
    setError(false);
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 3, cacheBust: true });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], view.fileName, { type: "image/png" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `${s.diplomaTitle}: ${view.topic}` });
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = view.fileName;
        a.click();
      }
    } catch (err) {
      // Closing the share sheet is not an error.
      if (!(err instanceof DOMException && err.name === "AbortError")) setError(true);
    }
    setBusy(false);
  }

  return (
    <Stage className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-5 py-5">
      <div ref={cardRef} className="w-full max-w-[380px] shrink-0 rounded-[28px] bg-stage-horizon p-3" data-testid="diploma-card">
        <article className="paper relative flex flex-col items-center gap-2 rounded-[20px] border-4 border-card-title px-6 pt-6 pb-7 text-center shadow-[0_8px_24px_rgb(0_0_0/0.22)]">
          <h1 className="text-4xl font-black tracking-[0.2em] text-card-title">{s.diplomaTitle.toUpperCase()}</h1>
          <Cat expression={failed ? "idle" : "proud"} size={150} />
          <p className="text-3xl leading-tight font-black text-outline" data-testid="diploma-name">
            {view.catName}
          </p>
          <p className="text-lg leading-snug font-bold text-text" data-testid="diploma-text">
            {failed ? s.diplomaAttended(view.topic) : s.diplomaPassed(view.topic)}
          </p>
          <p className="mt-2 text-5xl leading-none font-black text-card-title" data-testid="diploma-grade">
            {s.gradeLabel(view.grade, view.gradeWord)}
          </p>
          <p className="text-base font-extrabold text-text-muted" data-testid="diploma-score">
            {s.diplomaScore(view.score, view.total)}
          </p>
          <ul className="mt-3 flex w-full flex-col gap-1 text-left text-sm font-bold text-text">
            {view.steps.map((step) => (
              <li key={step.name} className="flex items-center gap-2" data-status={step.status}>
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                    step.status === "passed" ? "bg-done-circle text-primary-side" : step.status === "done" ? "bg-stage-horizon text-card-title" : "bg-locked-circle text-text-muted"
                  }`}
                >
                  {step.status === "passed" ? <CheckIcon className="size-4" /> : step.status === "done" ? "!" : "·"}
                </span>
                <span className="truncate">{step.name}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex w-full items-end justify-between">
            <span className="text-sm font-extrabold text-text-muted" data-testid="diploma-date">
              {view.date}
            </span>
            {/* The seal: a stamp-like ring in card-title. */}
            <span
              aria-hidden
              className="flex size-20 -rotate-12 items-center justify-center rounded-full border-4 border-double border-card-title px-2 text-center text-[11px] leading-tight font-black text-card-title uppercase opacity-90"
            >
              {s.diplomaSeal}
            </span>
          </div>
        </article>
      </div>

      {error && (
        <p className="text-center text-base font-bold text-white" role="alert">
          {s.shareError}
        </p>
      )}
      <div className="flex w-full max-w-[380px] flex-col gap-3">
        <Button block onClick={() => void share()} disabled={busy} data-testid="share-button">
          {busy ? "…" : s.share}
        </Button>
        <Button href={`/check/${view.checkId}/results`} variant="secondary" block>
          {s.seeMistakes}
        </Button>
        {failed && (
          <Link href={`/exam/${view.topicId}`} className="text-center text-lg font-extrabold text-white underline" data-testid="retry">
            {s.diplomaRetry}
          </Link>
        )}
        <Link href={`/path/${view.topicId}`} className="py-1 text-center text-lg font-extrabold text-outline/70">
          {s.toPath}
        </Link>
      </div>
    </Stage>
  );
}
