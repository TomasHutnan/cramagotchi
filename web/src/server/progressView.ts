/**
 * Read-only progress views over all topics (TASK7 part 1), for the student screens (TASK9):
 * subjects with their topics, one topic's steps and exam state, and the current topic.
 * Everything is computed in code from the DB and the content; no LLM.
 */
import { askFor, levelIn } from "./content/levels";
import { getSubjects } from "./content/subjects";
import { getSteps, getTopic, getVisibleTopics, localize, type Topic } from "./content/topics";
import type { Db } from "./db";
import * as repo from "./db/repo";
import { slotFreshness } from "./freshness";
import { worstFreshness, type Freshness } from "./game/freshness";
import { bestGrade, gradeFor, type GradeValue } from "./game/grade";

export type TopicStatus = "locked" | "open" | "examDone";
export type StepViewStatus = "locked" | "current" | "passed" | "done";
export type { Freshness } from "./game/freshness";
export type Mood = "ok" | "fading" | "forgetting";

export interface StepProgressView {
  conceptId: string;
  order: number;
  name: string;
  goal: string;
  status: StepViewStatus;
  /** The worst freshness of the step's slots (TASK7 part 4). */
  freshness: Freshness;
  /** Step checks of this step that were not all correct. */
  failedChecks: number;
  /** The newest check of the step (for "POZRI CHYBY"), if any. */
  latestCheckId: string | null;
}

export interface ExamState {
  state: "locked" | "available";
  attempts: number;
  bestGrade: GradeValue | null;
  bestCheckId: string | null;
  /** Questions at the cat's level (the exam hall card). */
  questionCount: number;
}

export interface TopicProgress {
  topicId: string;
  subjectId: string;
  order: number;
  title: string;
  status: TopicStatus;
  steps: StepProgressView[];
  passedSteps: number;
  finishedSteps: number;
  exam: ExamState;
  mood: Mood;
  /** The question of the most forgotten slot, for the Home line (null when the mood is ok). */
  moodAsk: string | null;
  /** The step of that slot (the "POMÔŽ JEJ SPOMENÚŤ SI" button). */
  moodConceptId: string | null;
}

export interface SubjectView {
  id: string;
  name: string;
  badge: string | null;
  locked: boolean;
  topics: TopicProgress[];
  comingSoon: string[];
  openTopics: number;
  /** 0..1: finished steps plus exams over all steps plus exams of the subject's topics. */
  progress: number;
}

function topicsOfSubject(subjectId: string): Topic[] {
  return getVisibleTopics()
    .filter((t) => t.subject === subjectId)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** Pure: a topic opens when it is the first of its subject or the topic before it has a finished exam (any grade). */
export function topicStatusFrom(x: { index: number; ownExams: number; previousExams: number }): TopicStatus {
  if (x.ownExams > 0) return "examDone";
  if (x.index <= 0) return "open";
  return x.previousExams > 0 ? "open" : "locked";
}

export function topicStatus(db: Db, catId: string, topic: Topic): TopicStatus {
  const siblings = topicsOfSubject(topic.subject);
  const index = siblings.findIndex((t) => t.id === topic.id);
  const exams = (id: string) => repo.listChecks(db, catId, { topicId: id, kind: "exam" }).length;
  return topicStatusFrom({ index, ownExams: exams(topic.id), previousExams: index > 0 ? exams(siblings[index - 1].id) : 0 });
}

export function topicProgress(db: Db, catId: string, topicId: string): TopicProgress | undefined {
  const topic = getTopic(topicId);
  const cat = repo.getCat(db, catId);
  if (!topic || !cat) return undefined;
  const level = levelIn(topic, cat.level);
  const progress = new Map(repo.getProgress(db, catId).map((p) => [p.conceptId, p]));
  const checks = repo.listChecks(db, catId, { topicId });
  const stepChecks = checks.filter((c) => c.kind === "step");
  const fresh = slotFreshness(db, catId, topic);
  const stepSlots = (s: ReturnType<typeof getSteps>[number]) => s.slots.filter((x) => fresh.has(x.id));

  const steps: StepProgressView[] = getSteps(topic).map((s) => {
    const mine = stepChecks.filter((c) => c.conceptId === s.id);
    return {
      conceptId: s.id,
      order: s.order,
      name: localize(s.name),
      goal: localize(s.goalByLevel?.[level] ?? s.goal),
      status: (progress.get(s.id)?.status ?? "locked") as StepViewStatus,
      freshness: worstFreshness(stepSlots(s).map((x) => fresh.get(x.id)!)),
      failedChecks: mine.filter((c) => !c.passed).length,
      latestCheckId: mine.at(-1)?.id ?? null,
    };
  });

  const exams = checks.filter((c) => c.kind === "exam");
  const graded = exams.map((c) => ({ id: c.id, grade: (c.grade ?? gradeFor(c.score, c.total).value) as GradeValue }));
  const best = bestGrade(graded.map((g) => g.grade));
  const finished = steps.filter((s) => s.status === "passed" || s.status === "done").length;
  const stalest = steps.find((s) => s.freshness === "forgotten") ?? steps.find((s) => s.freshness === "fading");
  const stalestSlot = (() => {
    if (!stalest) return undefined;
    const slots = stepSlots(getSteps(topic).find((s) => s.id === stalest.conceptId)!);
    return slots.find((x) => fresh.get(x.id) === stalest.freshness) ?? slots[0];
  })();

  return {
    topicId,
    subjectId: topic.subject,
    order: topic.order ?? 1,
    title: localize(topic.title),
    status: topicStatus(db, catId, topic),
    steps,
    passedSteps: steps.filter((s) => s.status === "passed").length,
    finishedSteps: finished,
    exam: {
      state: steps.length > 0 && finished === steps.length ? "available" : "locked",
      attempts: exams.length,
      bestGrade: best,
      // The earliest attempt with the best grade.
      bestCheckId: graded.find((g) => g.grade === best)?.id ?? null,
      questionCount: topic.gym.questions.filter((q) => !q.levels || q.levels.includes(level)).length,
    },
    mood: !stalest ? "ok" : stalest.freshness === "forgotten" ? "forgetting" : "fading",
    moodAsk: stalestSlot ? localize(askFor(stalestSlot, level)) : null,
    moodConceptId: stalest?.conceptId ?? null,
  };
}

export function subjectsView(db: Db, catId: string): SubjectView[] {
  return getSubjects().map((subject) => {
    const topics = topicsOfSubject(subject.id).flatMap((t) => topicProgress(db, catId, t.id) ?? []);
    const parts = topics.reduce((n, t) => n + t.steps.length + 1, 0);
    const done = topics.reduce((n, t) => n + t.finishedSteps + (t.exam.attempts > 0 ? 1 : 0), 0);
    return {
      id: subject.id,
      name: localize(subject.name),
      badge: subject.badge ? localize(subject.badge) : null,
      locked: subject.locked === true || topics.length === 0,
      topics,
      comingSoon: subject.comingSoon.map(localize),
      openTopics: topics.filter((t) => t.status !== "locked").length,
      progress: parts === 0 ? 0 : done / parts,
    };
  });
}

/** The topic with the newest activity (a message or a check), else the first open topic. */
export function currentTopicId(db: Db, catId: string): string | undefined {
  const visible = getVisibleTopics();
  const topicOf = new Map(visible.flatMap((t) => t.concepts.map((c) => [c.id, t.id] as const)));
  const times: { topicId: string; at: string }[] = [
    ...repo.lastMessageTimes(db, catId).flatMap((m) => (topicOf.has(m.conceptId) ? [{ topicId: topicOf.get(m.conceptId)!, at: m.at }] : [])),
    ...repo.listChecks(db, catId).filter((c) => visible.some((t) => t.id === c.topicId)).map((c) => ({ topicId: c.topicId, at: c.createdAt })),
  ];
  const newest = times.sort((a, b) => b.at.localeCompare(a.at))[0];
  if (newest) return newest.topicId;
  const ordered = getSubjects().flatMap((s) => topicsOfSubject(s.id));
  return ordered.find((t) => topicStatus(db, catId, t) !== "locked")?.id ?? ordered[0]?.id;
}
