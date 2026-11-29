/** Projector mode "Rozbor chýb" (TASK11 part 3): one misconception as a lesson starter. No names, no labels, no LLM. */
import { localize } from "../content/topics";
import type { Db } from "../db";
import { makeRng } from "./seed";
import { loadClass, misconceptionText, questionIndex } from "./classData";

export interface ProjectorView {
  misconception: string;
  question: string;
  options: { id: string; text: string }[];
  sentences: { text: string; wrong: boolean }[];
  affected: number;
  students: number;
  fixed: number;
}

export function projectorView(db: Db, classId: string, misconceptionId: string): ProjectorView | undefined {
  const data = loadClass(db, classId);
  const m = data?.misconceptions.find((x) => x.misconceptionId === misconceptionId);
  if (!data || !m) return undefined;
  const qIndex = questionIndex(data.topic);
  const qid = m.questionIds.find((id) => qIndex.get(id)?.isCheck) ?? m.questionIds[0];
  const q = qIndex.get(qid)!;
  const notes = new Map(data.notes.map((n) => [n.id, n]));
  const pick = (correct: boolean, max: number) => {
    const out: string[] = [];
    for (const a of data.answers) {
      if (a.questionId !== qid || a.correct !== correct || (!correct && a.misconceptionId !== misconceptionId)) continue;
      for (const id of a.citedEntryIds) {
        const t = notes.get(id)?.sourceText;
        if (t && !out.includes(t)) out.push(t);
      }
    }
    return out.slice(0, max);
  };
  // 2 right and 2 wrong; when the class has fewer different right sentences, more wrong ones fill up to 4.
  const right = pick(true, 2);
  const sentences = [...pick(false, 4 - right.length).map((text) => ({ text, wrong: true })), ...right.map((text) => ({ text, wrong: false }))];
  // Deterministic shuffle, so a reload shows the same order.
  const rng = makeRng([...misconceptionId].reduce((h, c) => h * 31 + c.charCodeAt(0), 7));
  for (let i = sentences.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [sentences[i], sentences[j]] = [sentences[j], sentences[i]];
  }
  return {
    misconception: misconceptionText(data.topic, misconceptionId),
    question: localize(q.text),
    options: q.options.map((o) => ({ id: o.id, text: localize(o.text) })),
    sentences,
    affected: m.affected,
    students: data.students.length,
    fixed: m.fixed,
  };
}
