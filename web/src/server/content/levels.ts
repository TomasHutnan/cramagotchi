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

/** The quick check of a step at this level. */
export function stepQuestionsFor(topic: Topic, concept: Concept, level: Level): Question[] {
  return questionsFor(topic, level).filter((q) => q.concept === concept.id);
}

/**
 * Slot rules the zod shape cannot express (path topics only):
 * - slot ids are unique in the topic, and slot/question levels are levels of the topic;
 * - every question of a step names slots, and they exist in the question's own concept;
 * - every step has at least one slot at every level;
 * - at every level, every slot of that level is used by at least one question of that level,
 *   so a wrong note in any slot can be caught by the step's quick check.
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

  for (const q of topic.gym.questions) {
    for (const l of q.levels ?? []) if (!levels.includes(l)) problems.push(`question ${q.id}: level "${l}" is not a topic level`);
    const concept = topic.concepts.find((c) => c.id === q.concept);
    if (!concept?.slots) continue;
    if (!q.slots) {
      problems.push(`question ${q.id}: missing slots`);
      continue;
    }
    for (const sid of q.slots) {
      if (!concept.slots.some((s) => s.id === sid)) problems.push(`question ${q.id}: slot "${sid}" is not a slot of concept ${concept.id}`);
    }
  }

  for (const c of topic.concepts) {
    if (!c.slots) continue;
    for (const level of levels) {
      const slots = c.slots.filter((s) => slotExistsAt(s, level));
      if (slots.length === 0) problems.push(`concept ${c.id}: no slot at level ${level}`);
      const questions = topic.gym.questions.filter((q) => q.concept === c.id && questionExistsAt(q, level));
      for (const s of slots) {
        if (!questions.some((q) => q.slots?.includes(s.id))) {
          problems.push(`slot ${s.id}: no question at level ${level} uses it`);
        }
      }
    }
  }
  return problems;
}
