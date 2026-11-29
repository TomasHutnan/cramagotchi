import { teacherSk as s } from "@/lib/i18n/teacher";
import type { Histogram } from "@/server/game/stats";
import { num } from "./ui";

const W = 640;
const H = 260;
const PAD = { l: 36, r: 16, t: 24, b: 36 };

/**
 * Exam histogram: one bar per score 0..max, a normal curve from the mean and standard deviation (scaled to counts),
 * and lines for the mean and median. Each bar links to the students with that score.
 */
/** `percentBins`: bins are tenths (0..10), labeled in %, and bars do not link to students. */
export function ExamHistogram({ h, max, percentBins = false }: { h: Histogram; max: number; percentBins?: boolean }) {
  const cw = (W - PAD.l - PAD.r) / (max + 1);
  const x = (score: number) => PAD.l + (score + 0.5) * cw;
  const pdf = (v: number) => (h.sd > 0 ? (h.n / (h.sd * Math.sqrt(2 * Math.PI))) * Math.exp(-((v - h.mean) ** 2) / (2 * h.sd ** 2)) : 0);
  const peak = Math.max(1, ...h.bins, pdf(h.mean));
  const top = Math.ceil(peak);
  const y = (count: number) => H - PAD.b - (count / top) * (H - PAD.t - PAD.b);

  const curve: string[] = [];
  if (h.n > 1 && h.sd > 0) {
    for (let i = 0; i <= 120; i++) {
      const v = -0.5 + ((max + 1) * i) / 120;
      curve.push(`${i === 0 ? "M" : "L"}${x(v).toFixed(1)},${y(pdf(v)).toFixed(1)}`);
    }
  }
  const ticks = Array.from({ length: top + 1 }, (_, i) => i).filter((i) => top <= 6 || i % 2 === 0);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={s.histTitle}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#F0E2C4" />
          <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" className="tnum fill-text-muted text-[11px]">
            {t}
          </text>
        </g>
      ))}
      {h.bins.map((count, score) => (
        <a key={score} href={percentBins ? undefined : `/teacher/students?score=${score}`}>
          <title>{`${score} z ${max}: ${count}`}</title>
          <rect x={x(score) - cw * 0.38} y={PAD.t} width={cw * 0.76} height={H - PAD.t - PAD.b} fill="transparent" />
          <rect
            x={x(score) - cw * 0.38}
            y={y(count)}
            width={cw * 0.76}
            height={Math.max(0, H - PAD.b - y(count))}
            rx={6}
            className="fill-primary stroke-primary-side hover:fill-primary-side"
            strokeWidth={1.5}
          />
          {count > 0 && (
            <text x={x(score)} y={y(count) - 6} textAnchor="middle" className="tnum fill-outline text-[12px] font-black">
              {count}
            </text>
          )}
          <text x={x(score)} y={H - PAD.b + 18} textAnchor="middle" className="tnum fill-text text-[12px] font-extrabold">
            {percentBins ? score * 10 : score}
          </text>
        </a>
      ))}
      {curve.length > 0 && <path d={curve.join(" ")} fill="none" stroke="#CC9437" strokeWidth={2.5} />}
      {h.n > 0 && (
        <>
          <line x1={x(h.mean)} x2={x(h.mean)} y1={PAD.t - 8} y2={H - PAD.b} stroke="#1F1B16" strokeWidth={1.5} strokeDasharray="5 4" />
          <text x={x(h.mean) - 5} y={PAD.t - 10} textAnchor="end" className="fill-outline text-[11px] font-extrabold">
            {s.histMean} {percentBins ? `${Math.round(h.mean * 10)} %` : num(h.mean)}
          </text>
          <line x1={x(h.median)} x2={x(h.median)} y1={PAD.t + 6} y2={H - PAD.b} stroke="#E5484D" strokeWidth={1.5} strokeDasharray="2 3" />
          <text x={x(h.median) + 5} y={PAD.t + 14} className="fill-wrong text-[11px] font-extrabold">
            {s.histMedian} {percentBins ? `${Math.round(h.median * 10)} %` : num(h.median, h.median % 1 === 0 ? 0 : 1)}
          </text>
        </>
      )}
    </svg>
  );
}
