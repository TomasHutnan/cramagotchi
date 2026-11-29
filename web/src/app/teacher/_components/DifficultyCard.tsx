import { setLevelAction } from "../levelActions";
import type { ClassData } from "@/server/teacher/classData";
import { histogram } from "@/server/game/stats";
import { ExamHistogram } from "./ExamHistogram";
import { Card } from "./ui";

const OPTIONS = [
  { level: "younger", label: "Ľahšia" },
  { level: "older", label: "Bežná" },
  { level: "advanced", label: "Náročnejšia" },
] as const;

const VERDICT = {
  ok: { chip: "Primerané", cls: "bg-primary text-primary-text" },
  tooEasy: { chip: "Príliš ľahké", cls: "bg-stage-horizon text-white" },
  tooHard: { chip: "Príliš ťažké", cls: "bg-wrong text-white" },
} as const;

/** Prehľad (TASK11 part 2): first-try scores of the class, a verdict, and the material level for this topic. */
export function DifficultyCard({ data }: { data: ClassData }) {
  const d = data.difficulty;
  const pct = Math.round(d.mean * 100);
  const sentence =
    d.verdict === "tooEasy"
      ? `${pct} % správne na prvý pokus. Väčšina triedy nemá čo naučiť mačku.`
      : d.verdict === "tooHard"
        ? `Len ${pct} % správne na prvý pokus. Materiál je pre triedu priťažký.`
        : `${pct} % správne na prvý pokus. Trieda má čo vysvetľovať a zvláda to.`;
  const current = d.level ?? "older";
  const i = OPTIONS.findIndex((o) => o.level === current);
  const recommended = d.verdict === "tooEasy" ? OPTIONS[i + 1]?.level : d.verdict === "tooHard" ? OPTIONS[i - 1]?.level : undefined;
  const single = d.levels.length <= 1;
  const h = histogram(d.scores.map((x) => Math.round(x * 10)), 10);
  return (
    <Card
      title="Náročnosť materiálu"
      action={
        <span className={`rounded-full px-3 py-1 text-sm font-black ${VERDICT[d.verdict].cls}`} data-testid="verdict">
          {VERDICT[d.verdict].chip}
        </span>
      }
    >
      <div className="grid grid-cols-[1fr_300px] items-start gap-6">
        <div>
          <ExamHistogram h={h} max={10} percentBins />
          <p className="text-xs text-text-muted">Správne odpovede na prvý pokus pri kontrolách krokov, po 10 %.</p>
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-base font-extrabold">{sentence}</p>
          <form action={setLevelAction} title={single ? "Táto téma má jednu úroveň." : undefined}>
            <input type="hidden" name="classId" value={data.info.id} />
            <input type="hidden" name="topicId" value={data.topic.id} />
            <span className="mb-1 block text-xs font-extrabold text-text-muted">Náročnosť</span>
            <div className="flex overflow-hidden rounded-xl border-2 border-[#F0E2C4]" data-testid="level-control">
              {OPTIONS.map((o) => (
                <button
                  key={o.level}
                  name="level"
                  value={o.level}
                  disabled={single}
                  className={`relative flex-1 px-2 py-2 text-sm font-extrabold disabled:opacity-50 ${
                    o.level === current ? "bg-primary text-primary-text" : o.level === recommended ? "bg-card-head text-card-title ring-2 ring-stage-horizon ring-inset" : "bg-white hover:bg-sheet"
                  }`}
                >
                  {o.label}
                  {o.level === recommended && <span className="block text-[10px] font-black uppercase">Odporúčame</span>}
                </button>
              ))}
            </div>
          </form>
        </div>
      </div>
    </Card>
  );
}
