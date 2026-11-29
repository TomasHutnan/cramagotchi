/** What the debug menu's State section shows. Debug only (the routes 404 without DEBUG_TOOLS=1). */
import { effectiveCacheMode, effectiveLlmMode } from "../ai/client";
import { getDemoTopic, getStep, getSteps, localize } from "../content/topics";
import type { Db } from "../db";
import * as repo from "../db/repo";
import { loadSlots } from "../dialogueState";
import { debugAnswer, getDebugAnswers } from "./answers";
import { getSwitches, type DebugSwitches } from "./switches";

export interface DebugState {
  cat: { id: string; name: string; level: repo.CatLevel } | null;
  llmMode: string;
  llmCache: string;
  switches: DebugSwitches;
  steps: { id: string; order: number; name: string; status: repo.StepStatus }[];
  current: {
    conceptId: string;
    order: number;
    name: string;
    slots: { id: string; ask: string; status: repo.SlotStatus; dontKnowCount: number; confusedCount: number; correct: string; wrong: string }[];
  } | null;
  notes: { active: number; inactive: number };
  demoScript: { index: number; label: string; step: string; text: string }[];
}

export function getDebugState(db: Db, cat: repo.Cat | undefined): DebugState {
  const topic = getDemoTopic();
  const progress = cat ? new Map(repo.getProgress(db, cat.id).map((p) => [p.conceptId, p.status])) : new Map();
  const steps = getSteps(topic).map((s) => ({ id: s.id, order: s.order, name: localize(s.name), status: progress.get(s.id) ?? "locked" }));
  const currentId = steps.find((s) => s.status === "current")?.id;
  const step = cat && currentId ? getStep(topic, currentId) : undefined;
  const entries = cat ? repo.listEntries(db, cat.id) : [];
  return {
    cat: cat ? { id: cat.id, name: cat.name, level: cat.level } : null,
    llmMode: effectiveLlmMode(),
    llmCache: effectiveCacheMode(),
    switches: getSwitches(),
    steps,
    current:
      cat && step
        ? {
            conceptId: step.id,
            order: step.order,
            name: localize(step.name),
            slots: loadSlots(db, cat, step).map((s) => ({
              id: s.id,
              ask: s.ask,
              status: s.status,
              dontKnowCount: s.dontKnowCount,
              confusedCount: s.confusedCount,
              correct: debugAnswer(s.id, "correct") ?? "",
              wrong: debugAnswer(s.id, "wrong") ?? "",
            })),
          }
        : null,
    notes: { active: entries.filter((e) => e.active).length, inactive: entries.filter((e) => !e.active).length },
    demoScript: getDebugAnswers().demoScript.map((d, index) => ({ index, ...d })),
  };
}
