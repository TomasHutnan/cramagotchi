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

/** In order: a topic without the cat's level uses its highest level (`levelIn`). */
export const LEVELS = ["younger", "older", "advanced", "university"] as const;
export type Level = (typeof LEVELS)[number];
export const LevelSchema = z.enum(LEVELS);
/** Per-level overrides of a text; missing levels use the default wording. */
const ByLevel = z.object({
  younger: LocalizedText.optional(),
  older: LocalizedText.optional(),
  advanced: LocalizedText.optional(),
  university: LocalizedText.optional(),
});
/** Program code that belongs to a slot question or a check/exam question (shown as a code block, sent to the model with the question). */
const Code = z.string().min(1);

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
  code: Code.optional(),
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
  code: Code.optional(),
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
  /** The topic's place in its subject (1 = first). Required for visible topics. */
  order: z.number().int().positive().optional(),
  /** Hidden topics load and validate but never reach the student UI. */
  hidden: z.boolean().optional(),
  title: LocalizedText,
  levels: z.array(LevelSchema).min(1).optional(),
  defaultLevel: LevelSchema.optional(),
  concepts: z.array(ConceptSchema).min(1),
  misconceptions: z.array(z.object({ id: z.string().min(1), text: LocalizedText })),
  gym: z.object({ name: LocalizedText, questions: z.array(QuestionSchema).min(1) }),
  /** Per-slot quick-check questions (docs/DIALOGUE.md): one question per slot. Required for topics whose steps have slots. */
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
  const problems = checkAcrossTopics(topics);
  if (problems.length > 0) throw new Error(`content: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
  return topics;
}

/** Ids that must be unique across all topics: notes, checks and messages store concept, slot and question ids without a topic. */
export function idsOf(topic: Topic): { concept: string[]; slot: string[]; question: string[] } {
  return {
    concept: topic.concepts.map((c) => c.id),
    slot: topic.concepts.flatMap((c) => (c.slots ?? []).map((s) => s.id)),
    question: [...topic.gym.questions, ...(topic.checks?.questions ?? [])].map((q) => q.id),
  };
}

export function checkAcrossTopics(topics: Topic[]): string[] {
  const problems: string[] = [];
  for (const kind of ["concept", "slot", "question"] as const) {
    const owner = new Map<string, string>();
    for (const t of topics) {
      for (const id of new Set(idsOf(t)[kind])) {
        const other = owner.get(id);
        if (other) problems.push(`${kind} id "${id}" is in both ${other} and ${t.id}`);
        else owner.set(id, t.id);
      }
    }
  }
  for (const t of topics) {
    if (!t.hidden && isPathTopic(t) && t.order === undefined) problems.push(`topic ${t.id}: visible path topics need "order"`);
  }
  const places = topics.filter((t) => !t.hidden && t.order !== undefined).map((t) => `${t.subject}#${t.order}`);
  for (const d of duplicates(places)) problems.push(`two visible topics share subject and order ${d}`);
  return problems;
}

let cache: Topic[] | null = null;

export function getTopics(): Topic[] {
  if (!cache) cache = loadTopicsFrom(getEnv().contentDir);
  return cache;
}

export function getTopic(id: string): Topic | undefined {
  return getTopics().find((t) => t.id === id);
}

/** The visible path topics (not `hidden`), by subject and then `order`. */
export function getVisibleTopics(): Topic[] {
  return getTopics()
    .filter((t) => !t.hidden && isPathTopic(t))
    .sort((a, b) => a.subject.localeCompare(b.subject) || (a.order ?? 0) - (b.order ?? 0));
}

/** A visible topic by id (hidden topics never reach the student UI). */
export function findTopic(id: string): Topic | undefined {
  return getVisibleTopics().find((t) => t.id === id);
}

/** The visible topic a step (concept) belongs to. Concept ids are unique across topics. */
export function topicOfConcept(conceptId: string): Topic | undefined {
  return getVisibleTopics().find((t) => t.concepts.some((c) => c.id === conceptId));
}

/** The topic of the teacher app, the seed and the stage demo (TASK10: the teacher app covers photosynthesis only). */
export const DEMO_TOPIC_ID = "photosynthesis";

export function getDemoTopic(): Topic {
  const topic = getTopic(DEMO_TOPIC_ID);
  if (!topic || !isPathTopic(topic)) throw new Error(`demo topic "${DEMO_TOPIC_ID}" is missing or is not a path topic`);
  return topic;
}

export function getStep(topic: Topic, conceptId: string): StepConcept | undefined {
  return getSteps(topic).find((c) => c.id === conceptId);
}

/** A step of any visible topic, with its topic. */
export function findStep(conceptId: string): { topic: Topic; step: StepConcept } | undefined {
  const topic = topicOfConcept(conceptId);
  const step = topic && getStep(topic, conceptId);
  return topic && step ? { topic, step } : undefined;
}

/** A slot of a topic (any step), with its step. */
export function findSlot(topic: Topic, slotId: string): { concept: Concept; slot: Slot } | undefined {
  for (const concept of topic.concepts) {
    const slot = concept.slots?.find((s) => s.id === slotId);
    if (slot) return { concept, slot };
  }
  return undefined;
}

/** The UI is Slovak; topic text falls back to English when `sk` is missing. */
export function localize(text: LocalizedText): string {
  return text.sk ?? text.en;
}
