import Link from "next/link";
import { getDb } from "@/server/db";
import { teacherClassId } from "@/server/teacher/current";
import { loadClass } from "@/server/teacher/classData";
import { Card, daysAgo, PageTitle } from "../_components/ui";
import { StudentsTable, type StudentRow } from "./StudentsTable";

export const dynamic = "force-dynamic";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ score?: string; risk?: string; forgetting?: string }> }) {
  const q = await searchParams;
  const data = loadClass(getDb(), await teacherClassId());
  if (!data) return null;
  const score = q.score !== undefined && /^\d+$/.test(q.score) ? Number(q.score) : null;
  const risk = q.risk === "1";
  const forgetting = q.forgetting === "1";

  const rows: StudentRow[] = data.students
    .filter((s) => (score === null || s.exam?.score === score) && (!risk || s.risk !== null) && (!forgetting || s.forgottenSlots > 0))
    .map((s) => ({
      catId: s.catId,
      display: s.display,
      live: s.live,
      passed: s.passed,
      done: s.doneSteps,
      grade: s.bestGrade,
      forgotten: s.forgottenSlots,
      totalSteps: s.totalSteps,
      exam: s.exam?.score ?? null,
      examTotal: data.examTotal,
      open: s.openMisconceptions,
      self: s.selfCorrections,
      lastActivity: s.lastActivity,
      lastActivityLabel: daysAgo(s.lastActivity),
      streak: s.streak,
      risk: s.riskLabel,
    }));

  const filter = score !== null ? `skúška ${score} z ${data.examTotal}` : risk ? "potrebujú pomoc" : forgetting ? "zabúdajú" : null;
  return (
    <div className="flex max-w-[1180px] flex-col gap-5">
      <div className="flex items-end justify-between">
        <PageTitle sub={`${rows.length} z ${data.students.length} žiakov`}>Žiaci</PageTitle>
        <a href="/teacher/export" className="rounded-full bg-primary px-4 py-2 text-sm font-extrabold text-primary-text" data-testid="export">
          Export známok (CSV)
        </a>
      </div>
      {filter && (
        <div className="flex items-center gap-3 text-sm">
          <span className="rounded-full bg-card-head px-3 py-1 font-extrabold">Filter: {filter}</span>
          <Link href="/teacher/students" className="font-extrabold text-name hover:underline">
            zrušiť ✕
          </Link>
        </div>
      )}
      <Card>
        <StudentsTable rows={rows} />
      </Card>
    </div>
  );
}
