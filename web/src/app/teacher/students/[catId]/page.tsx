import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db";
import { gradeWord, type GradeValue } from "@/server/game/grade";
import { stepLabel } from "@/server/teacher/classData";
import { loadStudent, type TimelineEvent } from "@/server/teacher/studentData";
import { Card, Chip, daysAgo, LiveBadge, Quote, shortDate } from "../../_components/ui";

export const dynamic = "force-dynamic";

const LEVELS: Record<string, string> = { younger: "5. – 7. ročník", older: "8. – 9. ročník", advanced: "stredná škola", university: "vysoká škola" };

export default async function StudentPage({ params }: { params: Promise<{ catId: string }> }) {
  const { catId } = await params;
  const d = loadStudent(getDb(), catId);
  if (!d) notFound();
  const s = d.summary;
  const steps = d.data.steps;

  return (
    <div className="flex max-w-[1180px] flex-col gap-5">
      <Link href="/teacher/students" className="text-sm font-extrabold text-name hover:underline">
        ← Žiaci
      </Link>
      <div className="teacher-card flex flex-wrap items-center gap-x-10 gap-y-3 p-5">
        <div>
          <h1 className="text-3xl font-black">
            {s.display}
            {s.live && <LiveBadge />}
          </h1>
          <span className="text-sm text-text-muted">{LEVELS[s.level] ?? s.level}</span>
        </div>
        <Stat label="Postup" value={`${s.passed} / ${s.totalSteps}`} />
        <Stat label="Skúška" value={s.exam ? `${s.exam.score} / ${s.exam.total}` : "–"} />
        <Stat label="Známka" value={s.bestGrade ? `${s.bestGrade} · ${gradeWord(s.bestGrade as GradeValue)}` : "–"} />
        <Stat label="Pokusy" value={String(s.examAttempts)} />
        {s.doneSteps > 0 && <Stat label="Kroky s chybou" value={String(s.doneSteps)} />}
        <Stat label="Séria" value={`${s.streak} ${s.streak === 1 ? "deň" : s.streak >= 2 && s.streak <= 4 ? "dni" : "dní"}`} />
        <Stat label="Posledná aktivita" value={daysAgo(s.lastActivity)} />
        {s.riskLabel && <span className="rounded-full bg-wrong-bg px-3 py-1 text-sm font-extrabold text-wrong ring-1 ring-wrong">⚠ {s.riskLabel}</span>}
      </div>

      <div className="grid grid-cols-[1.4fr_1fr] items-start gap-5">
        <Card title="Zošit mačky – slovami žiaka">
          <div className="flex flex-col gap-4">
            {d.pages.map((p) => (
              <div key={p.conceptId} className="rounded-2xl border border-paper-line/60 bg-paper p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-black">
                    Krok {p.order} · {p.name}
                  </span>
                  <span className="text-xs font-extrabold text-text-muted">{p.state === "passed" ? "prejdený" : p.state === "done" ? "s chybou" : p.state === "current" ? "aktuálny" : "zamknutý"}</span>
                </div>
                {p.state === "locked" && p.slots.every((x) => x.notes.length === 0) ? (
                  <p className="font-hand text-2xl text-text-muted">???</p>
                ) : (
                  p.slots.map((slot) => (
                    <div key={slot.slotId} className="mb-2">
                      <p className="text-sm font-extrabold text-name">{slot.ask}</p>
                      {slot.notes.length === 0 ? (
                        <p className="font-hand text-xl text-text-muted">(nič)</p>
                      ) : (
                        <ul>
                          {slot.notes.map((n) => (
                            <li key={n.id} className="group relative w-fit">
                              <span className={`font-hand text-[22px] leading-tight text-ink ${n.active ? "" : "text-ink/50 line-through decoration-wrong decoration-2"}`}>
                                {n.text}
                              </span>
                              <span className="pointer-events-none absolute top-full left-0 z-20 mt-1 hidden w-max max-w-[420px] rounded-xl bg-outline px-3 py-2 text-sm text-white shadow-lg group-hover:block">
                                Žiak napísal: „{n.sourceText}“ <span className="text-white/60">· {shortDate(n.at)}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card title="Časová os">
            {d.timeline.length === 0 && <p className="text-sm text-text-muted">Zatiaľ nič.</p>}
            <ol className="flex flex-col">
              {d.timeline.map((e, i) => (
                <li key={i} className="flex gap-3 border-l-2 border-[#F0E2C4] pb-3 pl-4">
                  <span className="tnum w-12 shrink-0 text-xs font-extrabold text-text-muted">{shortDate(e.at)}</span>
                  <Event e={e} steps={steps} />
                </li>
              ))}
            </ol>
          </Card>

          <Card title="Chyby žiaka">
            {d.misconceptions.length === 0 && <p className="text-sm text-text-muted">Žiadne.</p>}
            <ul className="flex flex-col gap-3">
              {d.misconceptions.map((m) => (
                <li key={m.misconceptionId} className="flex flex-col gap-1">
                  <span className="flex items-center gap-2 font-black">
                    {m.text} <Chip fixed={m.fixed} />
                  </span>
                  {m.sentences.map((x) => (
                    <span key={x} className="text-sm">
                      <Quote>{x}</Quote>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs font-extrabold text-text-muted">{label}</span>
      <span className="tnum text-xl font-black">{value}</span>
    </div>
  );
}

const LEVEL_TAG: Record<string, string> = { younger: "ľahšia", older: "bežná", advanced: "náročnejšia", university: "VŠ" };
function LevelTag({ level }: { level: string | null }) {
  if (!level) return null;
  return <span className="ml-2 rounded-full bg-locked-circle px-2 py-0.5 text-[11px] font-extrabold text-text-muted">{LEVEL_TAG[level] ?? level}</span>;
}

function Event({ e, steps }: { e: TimelineEvent; steps: Parameters<typeof stepLabel>[0] }) {
  switch (e.kind) {
    case "teach":
      return (
        <span className="text-sm">
          Učil · {stepLabel(steps, e.conceptId)} · <span className="tnum">{e.messages}</span> {e.messages === 1 ? "správa" : e.messages < 5 ? "správy" : "správ"}
        </span>
      );
    case "check":
      return (
        <span className="text-sm">
          Kontrola · {stepLabel(steps, e.conceptId)} ·{" "}
          <span className={`tnum font-extrabold ${e.passed ? "text-primary-text" : "text-wrong"}`}>
            {e.passed ? "prešla" : "neprešla"} {e.score}/{e.total}
          </span>
          <LevelTag level={e.level} />
        </span>
      );
    case "reteach":
      return (
        <span className="text-sm">
          Preučil · prečiarkol: <span className="font-hand text-lg text-ink line-through decoration-wrong">{e.note}</span>
        </span>
      );
    case "exam":
      return (
        <span className="text-sm font-black">
          Záverečná skúška · <span className={`tnum ${e.passed ? "text-primary-text" : "text-wrong"}`}>{e.score}/{e.total}</span> ·{" "}
          <span className="tnum">známka {e.grade}</span>
          <LevelTag level={e.level} />
        </span>
      );
  }
}
