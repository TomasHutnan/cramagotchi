import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { getEnv } from "../env";
import { checkSlots } from "./levels";

export const LocalizedText = z.object({ en: z.string().min(1), sk: z.string().min(1).optional() });
export type LocalizedText = z.infer<typeof LocalizedText>;

export const OPTION_IDS = ["A", "B", "C", "D"] as const;
export type OptionId = (typeof OPTION_IDS)[number];

const OptionSchema = z.object({
  id: z.enum(OPTION_IDS),
  text: LocalizedText,
  misconception: z.string().nullable(),
});

export const LEVELS = ["younger", "older", "advanced"] as const;
export type Level = (typeof LEVELS)[number];
export const LevelSchema = z.enum(LEVELS);
/** Per-level overrides of a text; missing levels use the default wording. */
const ByLevel = z.object({ younger: LocalizedText.optional(), older: LocalizedText.optional(), advanced: LocalizedText.optional() });

const QuestionSchema = z.object({
  id: z.string().min(1),
  concept: z.string().min(1),
  text: LocalizedText,
  options: z.array(OptionSchema).min(2).max(4),
  answer: z.enum(OPTION_IDS),
  /** The slots this question depends on (path topics). */
  slots: z.array(z.string().min(1)).min(1).optional(),
  /** Levels this question exists for; missing = all levels. */
  levels: z.array(LevelSchema).min(1).optional(),
});

export const PROBES = ["why", "how", "example"] as const;
export type Probe = (typeof PROBES)[number];

/** A question the cat asks in a step. Questions only: never answers or hints. */
const SlotSchema = z.object({
  id: z.string().min(1),
  ask: LocalizedText,
  askSimple: LocalizedText,
  askByLevel: ByLevel.optional(),
  probe: z.enum(PROBES).nullable(),
  levels: z.array(LevelSchema).min(1).optional(),
});

/** `order`, `goal`, `source` and `slots` are the step fields. A concept with all four is one step of the path. */
const ConceptSchema = z.object({
  id: z.string().min(1),
  name: LocalizedText,
  description: LocalizedText,
  order: z.number().int().positive().optional(),
  goal: LocalizedText.optional(),
  goalByLevel: ByLevel.optional(),
  source: LocalizedText.optional(),
  sourceByLevel: ByLevel.optional(),
  slots: z.array(SlotSchema).min(1).optional(),
});

export const TopicSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  level: z.string().min(1),
  subject: z.string().min(1),
  title: LocalizedText,
  levels: z.array(LevelSchema).min(1).optional(),
  defaultLevel: LevelSchema.optional(),
  concepts: z.array(ConceptSchema).min(1),
  misconceptions: z.array(z.object({ id: z.string().min(1), text: LocalizedText })),
  gym: z.object({ name: LocalizedText, questions: z.array(QuestionSchema).min(1) }),
  /** Per-slot quick-check questions (docs/DIALOGUE.md). Loaded and validated; the quick check still uses `gym` until TASK5. */
  checks: z.object({ questions: z.array(QuestionSchema) }).optional(),
});

export type Topic = z.infer<typeof TopicSchema>;
export type Question = Topic["gym"]["questions"][number];
export type Concept = Topic["concepts"][number];
export type Slot = z.infer<typeof SlotSchema>;
export type StepConcept = Concept & { order: number; goal: LocalizedText; source: LocalizedText; slots: Slot[] };

export function isStepConcept(c: Concept): c is StepConcept {
  return c.order !== undefined && c.goal !== undefined && c.source !== undefined && c.slots !== undefined;
}

/** A path topic has the step fields on every concept. Only path topics reach the student UI. */
export function isPathTopic(topic: Topic): boolean {
  return topic.concepts.every(isStepConcept);
}

/** The steps of a path topic, sorted by `order`. Empty for a topic that is not a path topic. */
export function getSteps(topic: Topic): StepConcept[] {
  if (!isPathTopic(topic)) return [];
  return (topic.concepts as StepConcept[]).slice().sort((a, b) => a.order - b.order);
}

function duplicates(ids: string[]): string[] {
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}

/** Cross-reference checks the zod shape cannot express. Returns a list of problems (empty = valid). */
export function checkTopicIntegrity(topic: Topic): string[] {
  const problems: string[] = [];
  const conceptIds = topic.concepts.map((c) => c.id);
  const misconceptionIds = topic.misconceptions.map((m) => m.id);
  const questionIds = [...topic.gym.questions, ...(topic.checks?.questions ?? [])].map((q) => q.id);

  for (const [label, ids] of [["concept", conceptIds], ["misconception", misconceptionIds], ["question", questionIds]] as const) {
    for (const d of duplicates([...ids])) problems.push(`duplicate ${label} id "${d}"`);
  }

  for (const q of [...topic.gym.questions, ...(topic.checks?.questions ?? [])]) {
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

  const stepConcepts = topic.concepts.filter(isStepConcept);
  for (const c of topic.concepts) {
    const set = [c.order, c.goal, c.source, c.slots].filter((f) => f !== undefined).length;
    if (set !== 0 && set !== 4) problems.push(`concept ${c.id}: order, goal, source and slots must all be set or all be missing`);
  }
  if (stepConcepts.length > 0) {
    const orders = stepConcepts.map((c) => c.order).sort((a, b) => a - b);
    if (orders.some((o, i) => o !== i + 1)) {
      problems.push(`step order must run 1..${orders.length} without gaps or repeats (found ${orders.join(",")})`);
    }
    for (const c of stepConcepts) {
      if (!topic.gym.questions.some((q) => q.concept === c.id)) problems.push(`step concept ${c.id} has no question`);
    }
    problems.push(...checkSlots(topic));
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

/** The one path topic of the demo build. */
export const DEMO_TOPIC_ID = "photosynthesis";

export function getDemoTopic(): Topic {
  const topic = getTopic(DEMO_TOPIC_ID);
  if (!topic || !isPathTopic(topic)) throw new Error(`demo topic "${DEMO_TOPIC_ID}" is missing or is not a path topic`);
  return topic;
}

export function getStep(topic: Topic, conceptId: string): StepConcept | undefined {
  return getSteps(topic).find((c) => c.id === conceptId);
}

/** The UI is Slovak; topic text falls back to English when `sk` is missing. */
export function localize(text: LocalizedText): string {
  return text.sk ?? text.en;
}
