import Link from "next/link";
import { teacherSk as s } from "@/lib/i18n/teacher";
import { localize } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { teacherClassId } from "@/server/teacher/current";
import { sendBackCandidates, sendBackStats } from "@/server/teacher/sendBack";
import { SendBackButton } from "./_components/SendBackButton";
import { loadClass, misconceptionText, questionIndex, stepLabel } from "@/server/teacher/classData";
import { ExamHistogram } from "./_components/ExamHistogram";
import { GradeChart } from "./_components/GradeChart";
import { DifficultyCard } from "./_components/DifficultyCard";
import { Heatmap } from "./_components/Heatmap";
import { Card, FixedOpenBar, num, pct, Quote } from "./_components/ui";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const data = loadClass(getDb(), await teacherClassId());
  if (!data) return null;
  const sent = sendBackStats(getDb(), data.info.id);
  const { students, histogram: h, examTotal, steps, topic } = data;
  const live = students.filter((x) => x.live).length;
  const atRisk = students.filter((x) => x.risk).length;
  const forgetting = students.filter((x) => x.forgottenSlots > 0).length;
  const passedSteps = students.reduce((a, x) => a + x.passed, 0);
  const qIndex = questionIndex(topic);
  const maxActivity = Math.max(1, ...data.activity.map((d) => d.count));

  return (
    <div className="flex max-w-[1180px] flex-col gap-5">
      <div className="grid grid-cols-6 gap-4">
        <Kpi label={s.kpiStudents} value={String(students.length)} detail={s.kpiLive(live)} />
        <Kpi
          label={s.kpiExamMean}
          value={h.n ? `${num(h.mean)} / ${examTotal}` : "–"}
          detail={
            h.n
              ? `${s.kpiMedian(num(h.median, h.median % 1 === 0 ? 0 : 1))} · ${s.kpiGradeMean(num(data.grades.mean))}`
              : s.histNoExam(data.withoutExam)
          }
        />
        <Kpi label={s.kpiStepsDone} value={pct(data.passedShare)} detail={s.kpiStepsDetail(passedSteps, students.length * steps.length)} />
        <Kpi
          label={s.kpiSelf}
          value={String(data.selfCorrections.corrected)}
          detail={s.kpiSelfDetail(pct(data.selfCorrections.share))}
        />
        <Link href="/teacher/students?forgetting=1" className="block" data-testid="kpi-forgetting">
          <Kpi label={s.kpiForgetting} value={String(forgetting)} detail={s.kpiForgettingDetail} />
        </Link>
        <Link href="/teacher/students?risk=1" className="block">
          <Kpi label={s.kpiRisk} value={String(atRisk)} detail={`${s.kpiRiskLink} →`} danger={atRisk > 0} />
        </Link>
      </div>

      <div className="grid grid-cols-[1.25fr_1fr] gap-5">
        <Card title={s.histTitle} action={<span className="text-sm text-text-muted">{s.histNoExam(data.withoutExam)}</span>}>
          <div className="grid grid-cols-[1fr_170px] items-end gap-4">
            <ExamHistogram h={h} max={examTotal} />
            <div data-testid="grade-chart">
              <p className="text-sm font-black">{s.gradesTitle}</p>
              <p className="mb-2 text-xs text-text-muted">{s.gradesHint}</p>
              <GradeChart counts={data.grades.counts} />
            </div>
          </div>
          <p className="mt-1 text-xs text-text-muted">{s.histHint}</p>
        </Card>

        <Card title={s.tomorrowTitle}>
          {data.forTomorrow.length === 0 && <p className="text-sm text-text-muted">{s.none}</p>}
          <ol className="flex flex-col gap-3">
            {data.forTomorrow.map((f, i) => (
              <li key={f.misconceptionId} className="rounded-2xl bg-sheet p-4">
                <div className="flex items-start gap-3">
                  <span className="tnum flex size-7 shrink-0 items-center justify-center rounded-full bg-card-head text-sm font-black">{i + 1}</span>
                  <div className="flex flex-col gap-1">
                    <span className="font-black">{misconceptionText(topic, f.misconceptionId)}</span>
                    <span className="text-xs font-extrabold text-wrong">{s.tomorrowOpen(f.open)}</span>
                    {f.example && (
                      <span className="text-sm">
                        <Quote>{f.example}</Quote>
                      </span>
                    )}
                    <span className="mt-1 text-sm">
                      <span className="font-extrabold text-primary-text">{s.tomorrowOpener}</span>{" "}
                      {localize(qIndex.get(f.questionId)?.text ?? { en: f.questionId })}
                    </span>
                    <Link href={`/teacher/projector/${f.misconceptionId}`} className="mt-1 w-fit text-sm font-extrabold text-name hover:underline" data-testid="projector-link">
                      Spustiť na projektore →
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <DifficultyCard data={data} />

      <Card
        title={s.wrongTitle}
        action={
          <Link href="/teacher/misconceptions" className="text-sm font-extrabold text-primary-text hover:underline">
            {s.all} →
          </Link>
        }
      >
        {data.misconceptions.length === 0 && <p className="text-sm text-text-muted">{s.none}</p>}
        <table className="tt w-full text-sm">
          <tbody>
            {data.misconceptions.slice(0, 5).map((m) => (
              <tr key={m.misconceptionId} className="border-t border-[#F0E2C4] first:border-t-0">
                <td className="w-[300px] py-2 pr-4 font-black">{misconceptionText(topic, m.misconceptionId)}</td>
                <td className="pr-4 whitespace-nowrap text-text-muted">{stepLabel(steps, m.conceptId)}</td>
                <td className="tnum pr-4 whitespace-nowrap">{s.affected(m.affected)}</td>
                <td className="pr-4">
                  <FixedOpenBar fixed={m.fixed} open={m.open} />
                </td>
                <td className="max-w-[300px] truncate">{m.examples[0] && <Quote>{m.examples[0].text}</Quote>}</td>
                <td className="py-2 pl-2">
                  <SendBackButton
                    misconceptionId={m.misconceptionId}
                    pending={sendBackCandidates(data.answers, m.misconceptionId, m.questionIds).length}
                    sent={sent.get(m.misconceptionId)?.sent ?? 0}
                    fixed={sent.get(m.misconceptionId)?.fixed ?? 0}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card title={s.heatTitle}>
        <Heatmap students={students} steps={steps} examTotal={examTotal} />
      </Card>

      <Card title={s.activityTitle} action={<span className="text-sm text-text-muted">{s.activityDetail}</span>}>
        <div className="flex h-32 items-end gap-2">
          {data.activity.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={`${d.day}: ${d.count}`}>
              <span className="tnum text-[11px] font-extrabold text-text">{d.count || ""}</span>
              <div className="w-full rounded-t-md bg-primary" style={{ height: `${(d.count / maxActivity) * 80}px`, minHeight: 2 }} />
              <span className="tnum text-[10px] text-text-muted">{`${Number(d.day.slice(8))}.${Number(d.day.slice(5, 7))}.`}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Kpi({ label, value, detail, danger = false }: { label: string; value: string; detail: string; danger?: boolean }) {
  return (
    <div className="teacher-card flex h-full flex-col gap-1 p-5">
      <span className="text-sm font-extrabold text-text-muted">{label}</span>
      <span className={`tnum text-3xl font-black ${danger ? "text-wrong" : ""}`}>{value}</span>
      <span className="tnum text-sm text-text">{detail}</span>
    </div>
  );
}
