/** Loader for `content/debug-answers.json`: rehearsal answers per slot and the demo script. Debug only. */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getEnv } from "../env";

export const DebugAnswersSchema = z.object({
  slots: z.record(z.string(), z.object({ correct: z.string().min(1), wrong: z.string().min(1) })),
  demoScript: z.array(z.object({ label: z.string(), step: z.string(), text: z.string().min(1) })).default([]),
});
export type DebugAnswers = z.infer<typeof DebugAnswersSchema>;
export type AnswerVariant = "correct" | "wrong";

let cache: DebugAnswers | null = null;

export function getDebugAnswers(): DebugAnswers {
  if (!cache) {
    const file = path.resolve(getEnv().contentDir, "..", "debug-answers.json");
    cache = DebugAnswersSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
  }
  return cache;
}

export function debugAnswer(slotId: string, variant: AnswerVariant): string | undefined {
  return getDebugAnswers().slots[slotId]?.[variant];
}
