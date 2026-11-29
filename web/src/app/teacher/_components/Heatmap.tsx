import Link from "next/link";
import { teacherSk as s } from "@/lib/i18n/teacher";
import type { StudentSummary } from "@/server/teacher/classData";
import { LiveBadge } from "./ui";

const STATE: Record<string, string> = {
  passed: "bg-primary text-primary-side",
  done: "bg-stage-horizon text-white",
  current: "bg-card-head text-card-title",
  locked: "bg-locked-circle text-text-muted",
};

/** Students as rows (most progress first), steps and the exam as columns. Clicking a row opens the student. */
export function Heatmap({ students, steps, examTotal }: { students: StudentSummary[]; steps: { id: string; order: number }[]; examTotal: number }) {
  const rows = students
    .slice()
    .sort((a, b) => b.passed + b.doneSteps - (a.passed + a.doneSteps) || b.passed - a.passed || (b.exam?.score ?? -1) - (a.exam?.score ?? -1) || a.display.localeCompare(b.display, "sk"));
  const cols = `220px repeat(${steps.length}, 1fr) 1.2fr`;
  return (
    <div>
      <div className="grid gap-1 px-2 pb-2 text-xs font-extrabold text-text-muted" style={{ gridTemplateColumns: cols }}>
        <span>{s.heatStudent}</span>
        {steps.map((st) => (
          <span key={st.id} className="text-center">
            {st.order}
          </span>
        ))}
        <span className="text-center">{s.heatExam}</span>
      </div>
      <div className="flex flex-col gap-1">
        {rows.map((st) => (
          <Link
            key={st.catId}
            href={`/teacher/students/${st.catId}`}
            className="grid items-center gap-1 rounded-lg px-2 py-0.5 hover:bg-sheet"
            style={{ gridTemplateColumns: cols }}
          >
            <span className="truncate text-sm font-extrabold">
              {st.display}
              {st.live && <LiveBadge />}
            </span>
            {st.coverage.cells.map((c) => (
              <span key={c.conceptId} className={`tnum flex h-7 items-center justify-center rounded-md text-xs font-black ${STATE[c.state]}`}>
                {c.state === "done" ? "!" : c.failsBeforePass > 0 ? c.failsBeforePass : ""}
              </span>
            ))}
            <span
              className={`tnum flex h-7 items-center justify-center rounded-md text-xs font-black ${
                !st.exam ? "bg-locked-circle/50 text-text-muted" : st.exam.score * 2 < st.exam.total ? "bg-wrong text-white" : "bg-primary text-primary-text"
              }`}
            >
              {st.exam ? `${st.exam.score}/${examTotal}` : "–"}
            </span>
          </Link>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 px-2 text-xs text-text">
        <Legend cls={STATE.passed} label={s.heatLegendPassed} />
        <Legend cls={STATE.done} label={`! ${s.heatLegendDone}`} />
        <Legend cls={STATE.current} label={s.heatLegendCurrent} />
        <Legend cls={STATE.locked} label={s.heatLegendLocked} />
        <Legend cls="bg-wrong" label="skúška pod 50 %" />
        <span className="text-text-muted">{s.heatLegendFails}</span>
      </div>
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-3.5 rounded ${cls}`} /> {label}
    </span>
  );
}
