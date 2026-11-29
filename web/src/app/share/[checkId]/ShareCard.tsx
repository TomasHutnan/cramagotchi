"use client";

import { toPng } from "html-to-image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Cat } from "@/components/Cat";
import { CheckIcon, FlameIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
import { t } from "@/lib/i18n";
import type { ShareView } from "@/server/shareView";

/** The 9:16 card on the orange stage. "Zdieľať" renders it to PNG: the share sheet if files can be shared, else a download. */
export function ShareCard({ view }: { view: ShareView }) {
  const s = t();
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function share() {
    if (!cardRef.current || busy) return;
    setBusy(true);
    setError(false);
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 3, cacheBust: true });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], view.fileName, { type: "image/png" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: view.examName });
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = view.fileName;
        a.click();
      }
    } catch (err) {
      // The student closing the share sheet is not an error.
      if (!(err instanceof DOMException && err.name === "AbortError")) setError(true);
    }
    setBusy(false);
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-5 py-5">
      <div ref={cardRef} className="w-full max-w-[360px] shrink-0 overflow-hidden rounded-[28px] shadow-xl" data-testid="share-card">
        <Stage className="flex aspect-[9/16] flex-col items-center justify-between px-6 py-7 text-white">
          <div className="flex flex-col items-center gap-1 text-center">
            <p className="text-2xl leading-tight font-black" data-testid="share-headline">
              {s.shareHeadline(view.catName, view.passed)}
            </p>
            <p className="text-base font-bold opacity-90">{view.examName}</p>
          </div>
          <Cat expression="proud" size={170} />
          <p className="text-6xl font-black drop-shadow" data-testid="share-score">
            {s.score(view.score, view.total)}
          </p>
          <ul className="flex w-full flex-col gap-1 rounded-2xl bg-white/20 px-4 py-3 text-sm font-bold">
            {view.steps.map((step) => (
              <li key={step.name} className="flex items-center gap-2">
                <span className="flex size-5 shrink-0 items-center justify-center">{step.passed ? <CheckIcon className="size-5" /> : "·"}</span>
                <span className="truncate">{step.name}</span>
              </li>
            ))}
          </ul>
          <div className="flex w-full items-center justify-between text-sm font-extrabold">
            <span className="flex items-center gap-1">
              <FlameIcon className="size-5" />
              {s.shareStreak(view.streak)}
            </span>
            <span data-testid="share-date">{view.date}</span>
          </div>
        </Stage>
      </div>

      {error && (
        <p className="text-center text-base font-bold" role="alert">
          {s.shareError}
        </p>
      )}
      <Button block onClick={() => void share()} disabled={busy} data-testid="share-button">
        {busy ? "…" : s.share}
      </Button>
      <Link href={`/check/${view.checkId}`} className="py-1 text-center text-lg font-bold text-stone-600">
        {s.back}
      </Link>
    </main>
  );
}
