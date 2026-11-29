import Link from "next/link";
import { redirect } from "next/navigation";
import { Cat } from "@/components/Cat";
import { CheckIcon, FlameIcon, LockIcon, NotebookIcon } from "@/components/icons";
import { t } from "@/lib/i18n";
import { getDb } from "@/server/db";
import { getPathView, type PathStep } from "@/server/path";
import { getCurrentCat } from "@/server/session";

export const dynamic = "force-dynamic";

// Gentle zigzag, like a trail.
const OFFSETS = [0, 70, 100, 60, -10, -70, -90, -40];

function StepBubble({ step, index }: { step: PathStep; index: number }) {
  const s = t();
  const offset = OFFSETS[index % OFFSETS.length];
  const bubble =
    step.status === "passed"
      ? "bg-emerald-500 border-emerald-700 text-white"
      : step.status === "current"
        ? "bg-accent border-foreground text-white pulse-ring"
        : "bg-stone-300 border-stone-400 text-stone-500";
  const inner = (
    <div className="relative flex items-center gap-3" style={{ transform: `translateX(${offset}px)` }}>
      <span className={`flex size-20 shrink-0 items-center justify-center rounded-full border-4 text-3xl font-extrabold shadow-[0_5px_0_0_rgb(0_0_0/0.25)] ${bubble}`}>
        {step.status === "passed" ? <CheckIcon className="size-10" /> : step.status === "locked" ? <LockIcon className="size-8" /> : step.order}
      </span>
      <span className={`w-36 text-base leading-tight font-bold ${step.status === "locked" ? "text-stone-400" : ""}`}>
        <span className="block text-xs font-semibold tracking-wide uppercase opacity-60">{s.stepLabel(step.order)}</span>
        {step.name}
      </span>
      {step.status === "current" && (
        <span className="absolute -left-24 -top-6">
          <Cat expression="idle" size={80} />
        </span>
      )}
    </div>
  );
  return (
    <li className="flex justify-center" data-status={step.status} data-testid="step">
      {step.status !== "locked" ? (
        <Link href={`/step/${step.conceptId}`} aria-label={step.name}>
          {inner}
        </Link>
      ) : (
        <div aria-disabled={step.status === "locked"}>{inner}</div>
      )}
    </li>
  );
}

export default async function PathPage() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const s = t();
  const view = getPathView(getDb(), cat);

  return (
    <main className="flex flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between border-b-4 border-foreground/10 px-6 py-4">
        <span className="text-2xl font-extrabold">{view.catName}</span>
        <span className="flex items-center gap-1 text-2xl font-extrabold" aria-label={s.streak}>
          <FlameIcon className="size-8" />
          {view.streak}
        </span>
      </header>

      <div className="flex-1 overflow-y-auto pb-6">
        <h1 className="pt-6 pb-8 text-center text-4xl font-extrabold">{view.topicTitle}</h1>
        <ol className="flex flex-col gap-9">
          {view.steps.map((step, i) => (
            <StepBubble key={step.conceptId} step={step} index={i} />
          ))}
        </ol>
        <div className="mt-12 flex flex-col items-center gap-2">
          <span
            className={`flex size-28 items-center justify-center rounded-3xl border-4 text-5xl shadow-[0_6px_0_0_rgb(0_0_0/0.25)] ${
              view.examUnlocked ? "border-foreground bg-amber-300" : "border-stone-400 bg-stone-300 text-stone-500"
            }`}
          >
            {view.examUnlocked ? "🎓" : <LockIcon className="size-12" />}
          </span>
          <span className={`text-xl font-extrabold ${view.examUnlocked ? "" : "text-stone-400"}`}>{s.finalExam}</span>
        </div>
      </div>

      <footer className="shrink-0 border-t-4 border-foreground/10 p-4">
        <Link
          href="/notebook"
          className="flex items-center justify-center gap-3 rounded-2xl border-4 border-foreground bg-white py-4 text-2xl font-extrabold shadow-[0_5px_0_0_var(--foreground)] active:translate-y-1 active:shadow-none"
        >
          <NotebookIcon className="size-8" />
          {s.notebook}
        </Link>
      </footer>
    </main>
  );
}
