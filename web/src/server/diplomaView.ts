/** The diploma of a final exam (TASK7 part 3), for the `/diploma/:checkId` screen. Exam checks only, never answers. */
import { getSteps, getTopic, localize } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { gradeFor, gradeWord, type GradeValue } from "./game/grade";

export interface DiplomaView {
  checkId: string;
  catId: string;
  catName: string;
  topicId: string;
  topic: string;
  grade: GradeValue;
  gradeWord: string;
  score: number;
  total: number;
  /** d. M. yyyy */
  date: string;
  steps: { name: string; status: "passed" | "done" | "open" }[];
  fileName: string;
}

export function formatDiplomaDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
}

/** A file name without spaces or diacritics: "Lea-fotosynteza.png". */
export function diplomaFileName(catName: string, topicTitle: string): string {
  const slug = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  return `${slug(catName)}-${slug(topicTitle).toLowerCase()}.png`;
}

export function diplomaView(db: Db, checkId: string): DiplomaView | undefined {
  const check = repo.getCheck(db, checkId);
  if (!check || check.kind !== "exam") return undefined;
  const cat = repo.getCat(db, check.catId);
  const topic = getTopic(check.topicId);
  if (!cat || !topic) return undefined;
  // Older rows have no stored grade: compute it the same way.
  const grade = (check.grade ?? gradeFor(check.score, check.total).value) as GradeValue;
  const progress = new Map(repo.getProgress(db, cat.id).map((p) => [p.conceptId, p.status]));
  const title = localize(topic.title);
  return {
    checkId,
    catId: cat.id,
    catName: cat.name,
    topicId: topic.id,
    topic: title,
    grade,
    gradeWord: gradeWord(grade),
    score: check.score,
    total: check.total,
    date: formatDiplomaDate(check.createdAt),
    steps: getSteps(topic).map((s) => {
      const st = progress.get(s.id);
      return { name: localize(s.name), status: st === "passed" ? "passed" : st === "done" ? "done" : "open" };
    }),
    fileName: diplomaFileName(cat.name, title),
  };
}
