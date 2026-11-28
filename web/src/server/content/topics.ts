import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getEnv } from "../env";

export const LocalizedText = z.object({ en: z.string().min(1), sk: z.string().min(1).optional() });
export type LocalizedText = z.infer<typeof LocalizedText>;

export const OPTION_IDS = ["A", "B", "C", "D"] as const;
export type OptionId = (typeof OPTION_IDS)[number];

const OptionSchema = z.object({
  id: z.enum(OPTION_IDS),
  text: LocalizedText,
  misconception: z.string().nullable(),
});

const QuestionSchema = z.object({
  id: z.string().min(1),
  concept: z.string().min(1),
  text: LocalizedText,
  options: z.array(OptionSchema).min(2).max(4),
  answer: z.enum(OPTION_IDS),
});

export const TopicSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  level: z.string().min(1),
  subject: z.string().min(1),
  title: LocalizedText,
  concepts: z.array(z.object({ id: z.string().min(1), name: LocalizedText, description: LocalizedText })).min(1),
  misconceptions: z.array(z.object({ id: z.string().min(1), text: LocalizedText })),
  gym: z.object({ name: LocalizedText, questions: z.array(QuestionSchema).min(1) }),
});

export type Topic = z.infer<typeof TopicSchema>;
export type Question = Topic["gym"]["questions"][number];

function duplicates(ids: string[]): string[] {
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}

/** Cross-reference checks the zod shape cannot express. Returns a list of problems (empty = valid). */
export function checkTopicIntegrity(topic: Topic): string[] {
  const problems: string[] = [];
  const conceptIds = topic.concepts.map((c) => c.id);
  const misconceptionIds = topic.misconceptions.map((m) => m.id);
  const questionIds = topic.gym.questions.map((q) => q.id);

  for (const [label, ids] of [["concept", conceptIds], ["misconception", misconceptionIds], ["question", questionIds]] as const) {
    for (const d of duplicates([...ids])) problems.push(`duplicate ${label} id "${d}"`);
  }

  for (const q of topic.gym.questions) {
    const where = `question ${q.id}`;
    if (!conceptIds.includes(q.concept)) problems.push(`${where}: unknown concept "${q.concept}"`);
    const optionIds = q.options.map((o) => o.id);
    for (const d of duplicates(optionIds)) problems.push(`${where}: duplicate option id "${d}"`);
    const answerCount = optionIds.filter((id) => id === q.answer).length;
    if (answerCount !== 1) problems.push(`${where}: answer "${q.answer}" must match exactly one option (found ${answerCount})`);
    for (const o of q.options) {
      if (o.misconception !== null && !misconceptionIds.includes(o.misconception)) {
        problems.push(`${where} option ${o.id}: unknown misconception "${o.misconception}"`);
      }
      if (o.id === q.answer && o.misconception !== null) {
        problems.push(`${where}: the correct option ${o.id} must not carry a misconception`);
      }
    }
  }
  return problems;
}

/** Parse and validate one topic. Throws with every problem listed. */
export function parseTopic(raw: unknown, source = "topic"): Topic {
  const parsed = TopicSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`${source}: schema error\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  const problems = checkTopicIntegrity(parsed.data);
  if (problems.length > 0) throw new Error(`${source}: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
  return parsed.data;
}

export function loadTopicsFrom(dir: string): Topic[] {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const topics = files.map((f) => {
    const topic = parseTopic(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), f);
    if (`${topic.id}.json` !== f) throw new Error(`${f}: file name must be "${topic.id}.json"`);
    return topic;
  });
  for (const d of duplicates(topics.map((t) => t.id))) throw new Error(`duplicate topic id "${d}"`);
  return topics;
}

let cache: Topic[] | null = null;

export function getTopics(): Topic[] {
  if (!cache) cache = loadTopicsFrom(getEnv().contentDir);
  return cache;
}

export function getTopic(id: string): Topic | undefined {
  return getTopics().find((t) => t.id === id);
}

export type { Locale } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n";

/** Slovak first, English fallback. */
export function localize(text: LocalizedText, locale: Locale): string {
  return (locale === "sk" ? text.sk : undefined) ?? text.en;
}
