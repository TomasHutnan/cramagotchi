import { localize, type Question } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { teacherClassId } from "@/server/teacher/current";
import type { QuestionStat } from "@/server/game/stats";
import { loadClass, misconceptionText, stepLabel, type ClassData } from "@/server/teacher/classData";
import { Card, PageTitle, pct, ShareBar } from "../_components/ui";

export const dynamic = "force-dynamic";

export default async function QuestionsPage() {
  const data = loadClass(getDb(), await teacherClassId());
  if (!data) return null;
  const stats = new Map(data.questionStats.map((q) => [q.questionId, q]));
  return (
    <div className="flex max-w-[1180px] flex-col gap-5">
      <PageTitle sub="Úspešnosť na prvý pokus a najčastejšia zlá odpoveď mačiek.">Otázky</PageTitle>
      <Card title="Kontroly krokov">
        <QuestionTable questions={data.topic.checks?.questions ?? []} stats={stats} data={data} />
      </Card>
      <Card title="Záverečná skúška">
        <QuestionTable questions={data.topic.gym.questions} stats={stats} data={data} />
      </Card>
    </div>
  );
}

function QuestionTable({ questions, stats, data }: { questions: Question[]; stats: Map<string, QuestionStat>; data: ClassData }) {
  const order = new Map(data.steps.map((s) => [s.id, s.order]));
  // Sorted by p (hardest first); questions without answers last.
  const rows = questions.slice().sort((a, b) => (stats.get(a.id)?.firstTryRate ?? 2) - (stats.get(b.id)?.firstTryRate ?? 2) || (order.get(a.concept) ?? 0) - (order.get(b.concept) ?? 0));
  return (
    <table className="tt w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-text-muted">
          <th className="pb-2 font-extrabold">Otázka</th>
          <th className="pb-2 font-extrabold">Krok</th>
          <th className="pb-2 font-extrabold">Náročnosť (p)</th>
          <th className="pb-2 font-extrabold">Najčastejšia zlá odpoveď</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((q) => {
          const st = stats.get(q.id);
          const wrong = st?.topWrong ? q.options.find((o) => o.id === st.topWrong!.choice) : undefined;
          return (
            <tr key={q.id} className="border-t border-[#F0E2C4] align-middle">
              <td className="max-w-[420px] py-2 pr-4 font-extrabold">{localize(q.text)}</td>
              <td className="pr-4 whitespace-nowrap text-text-muted">{stepLabel(data.steps, q.concept)}</td>
              <td className="tnum pr-4 whitespace-nowrap">
                {st ? (
                  <>
                    <ShareBar value={st.firstTryRate} width={90} color={st.firstTryRate < 0.5 ? "bg-wrong" : "bg-primary-side"} />{" "}
                    <span className="ml-1 font-extrabold">{st.firstTryRate.toFixed(2).replace(".", ",")}</span> <span className="text-text-muted">({st.students})</span>
                    {st.firstTryRate > 0.85 && <span className="ml-2 rounded-full bg-sheet px-2 py-0.5 text-xs font-extrabold text-text-muted">ľahká</span>}
                    {st.firstTryRate < 0.3 && <span className="ml-2 rounded-full bg-wrong-bg px-2 py-0.5 text-xs font-extrabold text-wrong">ťažká</span>}
                  </>
                ) : (
                  <span className="text-text-muted">bez odpovedí</span>
                )}
              </td>
              <td className="py-2">
                {st?.topWrong && wrong ? (
                  <span className="flex flex-col">
                    <span>
                      <span className="font-extrabold text-wrong">
                        {wrong.id}) {localize(wrong.text)}
                      </span>{" "}
                      <span className="tnum text-text-muted">· {st.topWrong.count}×</span>
                    </span>
                    {st.topWrong.misconceptionId && <span className="text-xs text-text">{misconceptionText(data.topic, st.topWrong.misconceptionId)}</span>}
                  </span>
                ) : (
                  <span className="text-text-muted">–</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
