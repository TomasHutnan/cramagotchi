/** `content/subjects.json`: the subjects on the Predmety screen and their coming-soon topics. */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getEnv } from "../env";
import { LocalizedText } from "./topics";

export const SubjectSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: LocalizedText,
  order: z.number().int().positive(),
  badge: LocalizedText.optional(),
  /** Greyed topics shown after the real ones; they do nothing. */
  comingSoon: z.array(LocalizedText),
  /** A greyed subject marked "Čoskoro" (no topics yet). */
  locked: z.boolean().optional(),
});
export type Subject = z.infer<typeof SubjectSchema>;

export const SubjectsFileSchema = z.object({ _comment: z.string().optional(), subjects: z.array(SubjectSchema).min(1) });

export function parseSubjects(raw: unknown): Subject[] {
  const parsed = SubjectsFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`subjects.json: schema error\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  const ids = parsed.data.subjects.map((s) => s.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) throw new Error(`subjects.json: duplicate subject id "${dup}"`);
  return parsed.data.subjects.slice().sort((a, b) => a.order - b.order);
}

/** `subjects.json` sits next to the `topics` folder. */
export function subjectsFile(): string {
  return path.join(path.dirname(getEnv().contentDir), "subjects.json");
}

let cache: Subject[] | null = null;

export function getSubjects(): Subject[] {
  if (!cache) cache = parseSubjects(JSON.parse(fs.readFileSync(subjectsFile(), "utf8")));
  return cache;
}

export function getSubject(id: string): Subject | undefined {
  return getSubjects().find((s) => s.id === id);
}
