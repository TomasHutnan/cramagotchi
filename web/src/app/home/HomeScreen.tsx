"use client";

import { useEffect, useRef, useState } from "react";
import { Cat } from "@/components/Cat";
import { CapIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
import { t } from "@/lib/i18n";

/** Home: the cat on the stage with a status bubble; a tap pets it (a `pet` line for 2 s, lines in turn). */
export function HomeScreen({
  homeLine,
  petLines,
  assignment,
  mood = "ok",
  remindHref = null,
}: {
  homeLine: string;
  petLines: string[];
  assignment?: string | null;
  mood?: "ok" | "fading" | "forgetting";
  remindHref?: string | null;
}) {
  const s = t();
  const [pet, setPet] = useState<{ line: string; n: number } | null>(null);
  const next = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function onPet() {
    const line = petLines[next.current % petLines.length];
    next.current += 1;
    setPet({ line, n: next.current });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPet(null), 2000);
  }

  return (
    <>
      <Stage className="flex min-h-0 flex-1 flex-col items-center justify-end pb-6">
        <p
          key={pet?.n ?? 0}
          className="pop-in relative mx-8 mb-4 max-w-[340px] rounded-[20px] border-2 border-outline bg-white px-5 py-3 text-center text-xl leading-snug font-extrabold text-outline"
          data-testid="home-bubble"
          aria-live="polite"
        >
          {pet?.line ?? homeLine}
          <span aria-hidden className="absolute -bottom-[9px] left-1/2 size-4 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-outline bg-white" />
        </p>
        <button type="button" onClick={onPet} aria-label="Pohladkať mačku" className="cursor-pointer" data-testid="home-cat">
          <Cat expression={pet ? "gotit" : mood === "ok" ? "idle" : "sad"} size={300} preload motionKey={pet?.n} />
        </button>
      </Stage>
      <div className="shrink-0 bg-band px-6 pt-6 pb-9">
        {assignment && (
          <p className="mb-4 rounded-[16px] border-2 border-bar-track bg-white px-4 py-2 text-center text-lg font-extrabold text-name" data-testid="assignment">
            {assignment}
          </p>
        )}
        {mood !== "ok" && remindHref ? (
          <Button href={remindHref} block icon={<CapIcon className="size-8" />} data-testid="remind">
            {s.helpRemember}
          </Button>
        ) : (
          <Button href="/subjects" block icon={<CapIcon className="size-8" />}>
            {s.startTeaching}
          </Button>
        )}
      </div>
    </>
  );
}
