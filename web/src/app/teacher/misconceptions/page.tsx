import { localize } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { teacherClassId } from "@/server/teacher/current";
import { sendBackCandidates, sendBackStats } from "@/server/teacher/sendBack";
import { SendBackButton } from "../_components/SendBackButton";
import { loadClass, misconceptionText, questionIndex, stepLabel } from "@/server/teacher/classData";
import { Card, Chip, FixedOpenBar, PageTitle, Quote, shortDate } from "../_components/ui";

export const dynamic = "force-dynamic";

/** Every misconception the class taught, sorted by open count; a row expands to every sentence and the questions. */
export default async function MisconceptionsPage() {
  const data = loadClass(getDb(), await teacherClassId());
  const sent = data ? sendBackStats(getDb(), data.info.id) : new Map<string, { sent: number; fixed: number }>();
  if (!data) return null;
  const qIndex = questionIndex(data.topic);
  const names = new Map(data.students.map((s) => [s.catId, s]));

  return (
    <div className="flex max-w-[1180px] flex-col gap-5">
      <PageTitle sub="Čo mačky v triede verili, lebo ich to žiaci tak naučili. Klikni na riadok.">Chyby triedy</PageTitle>
      <Card>
        <div className="grid grid-cols-[1fr_230px_90px_260px] gap-4 px-3 pb-2 text-xs font-extrabold text-text-muted">
          <span>Chyba</span>
          <span>Krok</span>
          <span>Žiaci</span>
          <span>Opravili / otvorené</span>
        </div>
        <div className="flex flex-col">
          {data.misconceptions.map((m) => (
            <details key={m.misconceptionId} className="group border-t border-[#F0E2C4]">
              <summary className="grid cursor-pointer list-none grid-cols-[1fr_230px_90px_260px] items-center gap-4 rounded-lg px-3 py-3 hover:bg-sheet">
                <span className="font-black">
                  <span className="mr-2 inline-block text-text-muted transition-transform group-open:rotate-90">▸</span>
                  {misconceptionText(data.topic, m.misconceptionId)}
                </span>
                <span className="text-sm text-text-muted">{stepLabel(data.steps, m.conceptId)}</span>
                <span className="tnum font-extrabold">{m.affected}</span>
                <FixedOpenBar fixed={m.fixed} open={m.open} />
              </summary>
              <div className="flex gap-3 px-9 pt-1">
                <SendBackButton
                  misconceptionId={m.misconceptionId}
                  pending={sendBackCandidates(data.answers, m.misconceptionId, m.questionIds).length}
                  sent={sent.get(m.misconceptionId)?.sent ?? 0}
                  fixed={sent.get(m.misconceptionId)?.fixed ?? 0}
                />
                <a href={`/teacher/projector/${m.misconceptionId}`} className="rounded-full bg-primary px-4 py-1.5 text-sm font-extrabold text-primary-text" data-testid="projector-link">
                  Spustiť na projektore
                </a>
              </div>
              <div className="grid grid-cols-[1.4fr_1fr] gap-6 px-9 pt-1 pb-5">
                <div>
                  <h3 className="mb-2 text-sm font-black text-name">Vety žiakov</h3>
                  <ul className="flex flex-col gap-2">
                    {m.students
                      .slice()
                      .sort((a, b) => Number(a.fixed) - Number(b.fixed))
                      .flatMap((st) =>
                        (st.sentences.length ? st.sentences : [{ text: "", at: "" }]).map((x, i) => (
                          <li key={`${st.catId}-${i}`} className="grid grid-cols-[150px_1fr_50px_80px] items-baseline gap-3 text-sm">
                            <span className="truncate font-extrabold">{names.get(st.catId)?.display}</span>
                            <span>{x.text ? <Quote>{x.text}</Quote> : <span className="text-text-muted">(bez citovanej poznámky)</span>}</span>
                            <span className="tnum text-xs text-text-muted">{x.at ? shortDate(x.at) : ""}</span>
                            <span>
                              <Chip fixed={st.fixed} />
                            </span>
                          </li>
                        )),
                      )}
                  </ul>
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-black text-name">Otázky, ktoré to odhalili</h3>
                  <ul className="flex flex-col gap-3">
                    {m.questionIds.map((qid) => {
                      const q = qIndex.get(qid);
                      return (
                        <li key={qid} className="rounded-xl bg-sheet p-3 text-sm">
                          <span className="text-xs font-extrabold text-text-muted">{q?.isCheck ? "Kontrola kroku" : "Záverečná skúška"}</span>
                          <p className="font-extrabold">{q ? localize(q.text) : qid}</p>
                          {m.choices
                            .filter((c) => c.questionId === qid)
                            .map((c) => {
                              const opt = q?.options.find((o) => o.id === c.choice);
                              return (
                                <p key={c.choice} className="mt-1 text-wrong">
                                  {c.choice}) {opt ? localize(opt.text) : ""} <span className="tnum font-extrabold">· {c.count}×</span>
                                </p>
                              );
                            })}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            </details>
          ))}
        </div>
      </Card>
    </div>
  );
}
