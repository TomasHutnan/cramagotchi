/** The share card of a final exam (TASK7 part 2). Exam checks only; no nicknames or titles, never answers. */
import { t } from "@/lib/i18n";
import { getDemoTopic, getSteps, localize } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { catStreak } from "./path";

export interface ShareView {
  checkId: string;
  catId: string;
  catName: string;
  passed: boolean;
  examName: string;
  score: number;
  total: number;
  steps: { name: string; passed: boolean }[];
  streak: number;
  /** d. M. yyyy */
  date: string;
  fileName: string;
}

export function formatShareDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

export function getShareView(db: Db, checkId: string): ShareView | undefined {
  const check = repo.getCheck(db, checkId);
  if (!check || check.kind !== "exam") return undefined;
  const cat = repo.getCat(db, check.catId);
  if (!cat) return undefined;
  const topic = getDemoTopic();
  const progress = new Map(repo.getProgress(db, cat.id).map((p) => [p.conceptId, p.status]));
  return {
    checkId,
    catId: cat.id,
    catName: cat.name,
    passed: check.passed,
    examName: t().examTitle(localize(topic.title)),
    score: check.score,
    total: check.total,
    steps: getSteps(topic).map((s) => ({ name: localize(s.name), passed: progress.get(s.id) === "passed" })),
    streak: catStreak(db, cat.id),
    date: formatShareDate(check.createdAt),
    fileName: `${cat.name}-fotosynteza.png`,
  };
}
