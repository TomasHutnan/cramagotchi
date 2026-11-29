"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Cat } from "@/components/Cat";
import type { ProjectorView } from "@/server/teacher/projector";

/** Full screen, 3 steps: arrows or space move, Esc returns to the teacher app. */
export function Projector({ view }: { view: ProjectorView }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") router.push("/teacher");
      else if (e.key === "ArrowRight" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault();
        setStep((s) => Math.min(2, s + 1));
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") setStep((s) => Math.max(0, s - 1));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col gap-8 overflow-y-auto px-20 py-14 text-outline"
      style={{ background: "linear-gradient(180deg, var(--stage-top, #fcd37c), var(--stage-horizon))" }}
      onClick={() => setStep((s) => Math.min(2, s + 1))}
      data-testid="projector"
      data-step={step + 1}
    >
      <div className="absolute right-8 bottom-6">
        <Cat expression={step === 2 ? "proud" : "idle"} size={140} />
      </div>
      <p className="text-2xl font-black text-white/90 uppercase">
        {step === 0 ? "Čo myslíte?" : step === 1 ? "Ktorá veta naučila mačku zle? Prečo?" : "Rozbor"} · {step + 1}/3
      </p>
      {step === 0 && (
        <>
          <h1 className="max-w-[1200px] text-[40px] leading-tight font-black">{view.question}</h1>
          <ol className="grid max-w-[1200px] grid-cols-2 gap-5">
            {view.options.map((o) => (
              <li key={o.id} className="rounded-3xl bg-white px-7 py-5 text-[30px] font-extrabold">
                {o.id}) {o.text}
              </li>
            ))}
          </ol>
        </>
      )}
      {step >= 1 && (
        <ul className="flex max-w-[1200px] flex-col gap-5">
          {view.sentences.map((x, i) => (
            <li key={i} className="flex items-center gap-5 rounded-3xl bg-white px-7 py-5 text-[32px] leading-snug font-extrabold">
              {step === 2 && <span className={`text-[44px] font-black ${x.wrong ? "text-wrong" : "text-primary-side"}`}>{x.wrong ? "✗" : "✓"}</span>}
              <span className="font-hand text-[38px]">„{x.text}“</span>
            </li>
          ))}
        </ul>
      )}
      {step === 2 && (
        <p className="text-[34px] font-black">
          {view.misconception} · Táto chyba: {view.affected} z {view.students} mačiek. Opravilo sa samo: {view.fixed}.
        </p>
      )}
      <p className="mt-auto text-lg font-bold text-outline/60">→ / medzerník ďalej · Esc späť</p>
    </div>
  );
}
