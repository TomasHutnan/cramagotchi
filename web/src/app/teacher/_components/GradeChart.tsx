import { gradeWord, type GradeValue } from "@/server/game/grade";

/** Students per grade 1 to 5 as small vertical bars. Grade 5 is red. */
export function GradeChart({ counts }: { counts: number[] }) {
  const max = Math.max(1, ...counts);
  return (
    <div className="flex h-[180px] items-end gap-2" role="img" aria-label={counts.map((n, i) => `${i + 1}: ${n}`).join(", ")}>
      {counts.map((n, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1" title={`${i + 1} · ${gradeWord((i + 1) as GradeValue)}: ${n}`}>
          <span className="tnum text-xs font-black text-outline">{n || ""}</span>
          <div
            className={`w-full rounded-t-md border-[1.5px] ${i === 4 ? "border-wrong bg-wrong/70" : "border-primary-side bg-primary"}`}
            style={{ height: `${(n / max) * 120}px`, minHeight: 2 }}
          />
          <span className="tnum text-xs font-extrabold text-text">{i + 1}</span>
        </div>
      ))}
    </div>
  );
}
