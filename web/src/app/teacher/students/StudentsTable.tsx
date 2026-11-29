"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LiveBadge, ShareBar } from "../_components/ui";

export interface StudentRow {
  catId: string;
  display: string;
  live: boolean;
  passed: number;
  /** Steps that stayed done (checked with errors). */
  done: number;
  /** The best exam grade. */
  grade: number | null;
  /** Forgotten slots (newest note 7+ days old, no finished exam). */
  forgotten: number;
  totalSteps: number;
  exam: number | null;
  examTotal: number;
  open: number;
  self: number;
  lastActivity: string | null;
  lastActivityLabel: string;
  streak: number;
  risk: string | null;
}

type Key = "display" | "passed" | "done" | "exam" | "grade" | "forgotten" | "open" | "self" | "lastActivity" | "streak" | "risk";

const COLUMNS: { key: Key; label: string; numeric?: boolean }[] = [
  { key: "display", label: "Žiak" },
  { key: "passed", label: "Postup", numeric: true },
  { key: "done", label: "Kroky s chybou", numeric: true },
  { key: "exam", label: "Skúška", numeric: true },
  { key: "grade", label: "Známka", numeric: true },
  { key: "open", label: "Otvorené chyby", numeric: true },
  { key: "self", label: "Opravil sám", numeric: true },
  { key: "forgotten", label: "Zabúda", numeric: true },
  { key: "lastActivity", label: "Posledná aktivita" },
  { key: "streak", label: "Séria", numeric: true },
  { key: "risk", label: "Potrebuje pomoc" },
];

function compare(a: StudentRow, b: StudentRow, key: Key): number {
  const va = a[key];
  const vb = b[key];
  if (va === vb) return 0;
  if (va === null) return 1; // empty values last in both directions is handled by the caller
  if (vb === null) return -1;
  if (typeof va === "number" && typeof vb === "number") return va - vb;
  return String(va).localeCompare(String(vb), "sk", { numeric: true });
}

/** Every column sorts on click (again to reverse). A row opens the student. */
export function StudentsTable({ rows }: { rows: StudentRow[] }) {
  const router = useRouter();
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "display", dir: 1 });
  const sorted = rows.slice().sort((a, b) => {
    const empty = Number(a[sort.key] === null) - Number(b[sort.key] === null);
    return empty || compare(a, b, sort.key) * sort.dir || a.display.localeCompare(b.display, "sk", { numeric: true });
  });

  return (
    <table className="tt w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-text-muted">
          {COLUMNS.map((c) => (
            <th key={c.key} className="pb-2 font-extrabold">
              <button
                type="button"
                className="hover:text-outline"
                onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? (-s.dir as 1 | -1) : c.numeric ? -1 : 1 }))}
              >
                {c.label} {sort.key === c.key ? (sort.dir === 1 ? "▲" : "▼") : ""}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((r) => (
          <tr key={r.catId} onClick={() => router.push(`/teacher/students/${r.catId}`)} className="cursor-pointer border-t border-[#F0E2C4] hover:bg-sheet">
            <td className="font-extrabold whitespace-nowrap">
              {r.display}
              {r.live && <LiveBadge />}
            </td>
            <td className="tnum whitespace-nowrap">
              {r.passed} / {r.totalSteps} <ShareBar value={r.passed / r.totalSteps} width={64} />
            </td>
            <td className={`tnum ${r.done > 0 ? "font-extrabold text-card-title" : "text-text-muted"}`}>{r.done}</td>
            <td className={`tnum font-extrabold ${r.exam !== null && r.exam * 2 < r.examTotal ? "text-wrong" : ""}`}>{r.exam === null ? "–" : `${r.exam} / ${r.examTotal}`}</td>
            <td className={`tnum font-black ${r.grade === 5 ? "text-wrong" : ""}`}>{r.grade ?? "–"}</td>
            <td className={`tnum ${r.open > 0 ? "font-extrabold text-wrong" : "text-text-muted"}`}>{r.open}</td>
            <td className="tnum">{r.self}</td>
            <td className={`tnum whitespace-nowrap ${r.forgotten > 0 ? "font-extrabold text-name" : "text-text-muted"}`}>{r.forgotten > 0 ? `zzz ${r.forgotten}` : "–"}</td>
            <td className="whitespace-nowrap">{r.lastActivityLabel}</td>
            <td className="tnum">{r.streak > 0 ? `🔥 ${r.streak}` : "0"}</td>
            <td>{r.risk && <span className="rounded-full bg-wrong-bg px-2 py-0.5 text-xs font-extrabold whitespace-nowrap text-wrong">{r.risk}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
