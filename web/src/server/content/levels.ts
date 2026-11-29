/**
 * Level resolution (pure). The cat's level decides the slot wording, which slots exist,
 * the goal and reading text, and the exam questions. Missing overrides fall back to the default wording.
 */
import type { Concept, Level, LocalizedText, Question, Slot, StepConcept, Topic } from "./topics";
import { LEVELS } from "./topics";

export const DEFAULT_LEVEL: Level = "older";

export function topicLevels(topic: Topic): Level[] {
  return topic.levels ?? [...LEVELS];
}

/**
 * The level a cat uses in a topic: its own level when the topic has it, else the topic's highest level
 * (LEVELS order). A university cat gets advanced photosynthesis; every cat gets university IoT.
 */
export function levelIn(topic: Topic, level: Level): Level {
  const levels = topicLevels(topic);
  if (levels.includes(level)) return level;
  return [...LEVELS].reverse().find((l) => levels.includes(l)) ?? level;
}

export function slotExistsAt(slot: Slot, level: Level): boolean {
  return !slot.levels || slot.levels.includes(level);
}

export function questionExistsAt(q: Question, level: Level): boolean {
  return !q.levels || q.levels.includes(level);
}

/** Slots that exist at this level, in authored order. */
export function slotsFor(concept: StepConcept, level: Level): Slot[] {
  return concept.slots.filter((s) => slotExistsAt(s, level));
}

export function askFor(slot: Slot, level: Level): LocalizedText {
  return slot.askByLevel?.[level] ?? slot.ask;
}

/** The simpler wording for a confused student. The content has one simple wording for all levels. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- same signature as the other level helpers
export function askSimpleFor(slot: Slot, _level: Level): LocalizedText {
  return slot.askSimple;
}

export function goalFor(concept: StepConcept, level: Level): LocalizedText {
  return concept.goalByLevel?.[level] ?? concept.goal;
}

export function sourceFor(concept: StepConcept, level: Level): LocalizedText {
  return concept.sourceByLevel?.[level] ?? concept.source;
}

/** All exam questions at this level, in topic order. */
export function questionsFor(topic: Topic, level: Level): Question[] {
  return topic.gym.questions.filter((q) => questionExistsAt(q, level));
}

/** The quick check of a step at this level: one check question per slot of that level, in slot order. */
export function stepQuestionsFor(topic: Topic, concept: Concept, level: Level): Question[] {
  const checks = (topic.checks?.questions ?? []).filter((q) => q.concept === concept.id && questionExistsAt(q, level));
  const order = (concept.slots ?? []).map((s) => s.id);
  const pos = (q: Question) => {
    const i = order.indexOf(q.slots?.[0] ?? "");
    return i === -1 ? order.length : i;
  };
  return checks.slice().sort((a, b) => pos(a) - pos(b));
}

/** A question by id: the check questions first, then the exam. Old stored checks (exam ids) still resolve. */
export function findQuestion(topic: Topic, id: string): Question | undefined {
  return topic.checks?.questions.find((q) => q.id === id) ?? topic.gym.questions.find((q) => q.id === id);
}

/**
 * Slot rules the zod shape cannot express (path topics only):
 * - slot ids are unique in the topic, and slot/question levels are levels of the topic;
 * - every exam question of a step names slots of the topic (exam questions may combine steps);
 * - every step has at least one slot at every level;
 * - at every level, every slot of that level is used by at least one exam question of that level;
 * - path topics have `checks`: each check question names exactly one slot of its own concept, and at every
 *   level every slot of that level has exactly one check question of that level, so the quick check tests
 *   each slot's notes on their own and a wrong note can never be outvoted by correct notes in other slots.
 */
export function checkSlots(topic: Topic): string[] {
  const problems: string[] = [];
  const levels = topicLevels(topic);
  if (topic.defaultLevel && !levels.includes(topic.defaultLevel)) problems.push(`defaultLevel "${topic.defaultLevel}" is not in levels`);

  const allSlots = topic.concepts.flatMap((c) => c.slots ?? []);
  const ids = allSlots.map((s) => s.id);
  for (const d of [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))]) problems.push(`duplicate slot id "${d}"`);
  for (const s of allSlots) {
    for (const l of s.levels ?? []) if (!levels.includes(l)) problems.push(`slot ${s.id}: level "${l}" is not a topic level`);
  }

  const checks = topic.checks?.questions;
  const hasSlots = topic.concepts.some((c) => c.slots);
  if (hasSlots && !checks) problems.push("topic has slots but no checks.questions");
  for (const q of checks ?? []) {
    for (const l of q.levels ?? []) if (!levels.includes(l)) problems.push(`check question ${q.id}: level "${l}" is not a topic level`);
    const concept = topic.concepts.find((c) => c.id === q.concept);
    if (q.slots?.length !== 1) {
      problems.push(`check question ${q.id}: must name exactly one slot (found ${q.slots?.length ?? 0})`);
      continue;
    }
    if (!concept?.slots?.some((s) => s.id === q.slots![0])) problems.push(`check question ${q.id}: slot "${q.slots[0]}" is not a slot of concept ${q.concept}`);
  }

  for (const q of topic.gym.questions) {
    for (const l of q.levels ?? []) if (!levels.includes(l)) problems.push(`question ${q.id}: level "${l}" is not a topic level`);
    const concept = topic.concepts.find((c) => c.id === q.concept);
    if (!concept?.slots) continue;
    if (!q.slots) {
      problems.push(`question ${q.id}: missing slots`);
      continue;
    }
    // Exam questions may combine steps (an integrative question), so any slot of the topic is allowed.
    for (const sid of q.slots) {
      if (!ids.includes(sid)) problems.push(`question ${q.id}: slot "${sid}" is not a slot of this topic`);
    }
  }

  for (const c of topic.concepts) {
    if (!c.slots) continue;
    for (const level of levels) {
      const slots = c.slots.filter((s) => slotExistsAt(s, level));
      if (slots.length === 0) problems.push(`concept ${c.id}: no slot at level ${level}`);
      const questions = topic.gym.questions.filter((q) => questionExistsAt(q, level));
      for (const s of slots) {
        if (!questions.some((q) => q.slots?.includes(s.id))) {
          problems.push(`slot ${s.id}: no question at level ${level} uses it`);
        }
        if (checks) {
          const n = checks.filter((q) => q.slots?.length === 1 && q.slots[0] === s.id && questionExistsAt(q, level)).length;
          if (n !== 1) problems.push(`slot ${s.id}: needs exactly one check question at level ${level} (found ${n})`);
        }
      }
    }
  }
  return problems;
}
