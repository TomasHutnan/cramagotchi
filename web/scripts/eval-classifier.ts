/**
 * `npm run eval:classifier`: runs content/evals/classifier-cases.json against the model from web/.env.local
 * (LLM_MODE=live; in mock mode it runs the rule-based mock and says so). Scores what the app actually uses:
 * the classifier output after the deterministic overrides. Writes the result table into docs/EVALS.md.
 */
import "./load-env";
import fs from "node:fs";
import path from "node:path";
import { applyOverrides, classifyRaw, type ClassifyInput } from "../src/server/ai/classify";
import { llm } from "../src/server/ai/client";
import { getCatLines } from "../src/server/content/catLines";
import { askFor, slotsFor } from "../src/server/content/levels";
import { getDemoTopic, getStep, localize } from "../src/server/content/topics";
import { getEnv } from "../src/server/env";
import type { ClassifiedMessage } from "../src/server/game/dialogue";

interface Case {
  step: string;
  slot: string;
  message: string;
  expectedKind: string;
  expectedNoteSlots?: string[];
  notesContainAny?: string[];
  notesMustNotContain?: string[];
  existingNotes?: { id: string; slot: string; text: string }[];
  expectedRetracts?: string[];
  previousCatLine?: string;
}

const LEVEL = "older" as const;

// Eval only: wait and retry on rate limits (HTTP 429), so a busy gateway does not show up as wrong labels.
// The app itself never retries 4xx.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const originalChat = llm.chatJson.bind(llm);
llm.chatJson = (async (req: Parameters<typeof originalChat>[0]) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await originalChat(req);
    } catch (err) {
      if (!/429/.test(String(err)) || attempt >= 5) throw err;
      console.log(`   429, waiting ${20 * attempt} s`);
      await sleep(20_000 * attempt);
    }
  }
}) as typeof llm.chatJson;
const root = path.resolve(process.cwd(), "..");
const cases = (JSON.parse(fs.readFileSync(path.join(root, "content/evals/classifier-cases.json"), "utf8")) as { cases: Case[] }).cases;
const topic = getDemoTopic();

/** Lower case, no diacritics. */
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

function inputFor(c: Case): ClassifyInput {
  const step = getStep(topic, c.step);
  if (!step) throw new Error(`unknown step ${c.step}`);
  // As in the app: a previous line from the probe pools means the cat asked a follow-up about the current slot.
  const probeLines = Object.values(getCatLines().probes).flat();
  const probing = !!c.previousCatLine && probeLines.some((l) => c.previousCatLine!.endsWith(l));
  const slots = slotsFor(step, LEVEL).map((s) => ({ id: s.id, ask: localize(askFor(s, LEVEL)), current: s.id === c.slot, probing: probing && s.id === c.slot }));
  const current = slots.find((s) => s.current);
  if (!current) throw new Error(`slot ${c.slot} is not a slot of ${c.step} at ${LEVEL}`);
  return {
    level: LEVEL,
    slots,
    previousCatLine: c.previousCatLine ?? current.ask,
    notes: (c.existingNotes ?? []).map((n) => ({ id: n.id, slotId: n.slot, text: n.text })),
    message: c.message,
  };
}

interface Row {
  c: Case;
  out: ClassifiedMessage | null;
  error?: string;
  kindOk: boolean;
  slotsOk: boolean | null;
  containOk: boolean | null;
  mustNotOk: boolean | null;
  retractsOk: boolean | null;
}

function score(c: Case, out: ClassifiedMessage): Omit<Row, "c" | "out"> {
  const texts = out.notes.map((n) => norm(n.text));
  const slots = [...new Set(out.notes.map((n) => n.slot))].sort();
  const sameSet = (a: string[], b: string[]) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);
  return {
    kindOk: out.kind === c.expectedKind,
    slotsOk: c.expectedNoteSlots ? sameSet(slots, c.expectedNoteSlots) : null,
    containOk: c.notesContainAny ? c.notesContainAny.some((w) => texts.some((t) => t.includes(norm(w)))) : null,
    mustNotOk: c.notesMustNotContain ? !c.notesMustNotContain.some((w) => texts.some((t) => t.includes(norm(w)))) : null,
    retractsOk: c.expectedRetracts ? sameSet(out.retracts, c.expectedRetracts) : null,
  };
}

const pct = (a: number, b: number) => (b === 0 ? "-" : `${a} / ${b} (${Math.round((100 * a) / b)}%)`);
const count = (rows: Row[], k: "slotsOk" | "containOk" | "mustNotOk" | "retractsOk") => {
  const scored = rows.filter((r) => r[k] !== null);
  return pct(scored.filter((r) => r[k]).length, scored.length);
};

async function main() {
  const env = getEnv();
  console.log(`classifier eval: ${cases.length} cases, mode=${env.llmMode}, model=${env.chatModel}, level=${LEVEL}`);
  const rows: Row[] = [];
  for (const [i, c] of cases.entries()) {
    const input = inputFor(c);
    let row: Row;
    try {
      const out = applyOverrides(await classifyRaw(input), input);
      row = { c, out, ...score(c, out) };
    } catch (err) {
      row = { c, out: null, error: String(err), kindOk: false, slotsOk: c.expectedNoteSlots ? false : null, containOk: c.notesContainAny ? false : null, mustNotOk: c.notesMustNotContain ? false : null, retractsOk: c.expectedRetracts ? false : null };
    }
    rows.push(row);
    const bad = [row.kindOk, row.slotsOk, row.containOk, row.mustNotOk, row.retractsOk].some((x) => x === false);
    console.log(`${String(i + 1).padStart(2)} ${bad ? "MISS" : "ok  "} ${c.expectedKind.padEnd(10)} -> ${(row.out?.kind ?? "ERROR").padEnd(10)} "${c.message}" ${row.out?.notes.map((n) => `[${n.slot}] ${n.text}`).join(" | ") ?? row.error}`);
  }

  const kinds = [...new Set(cases.map((c) => c.expectedKind))];
  const overall = rows.filter((r) => r.kindOk).length;
  const misses = rows.filter((r) => [r.kindOk, r.slotsOk, r.containOk, r.mustNotOk, r.retractsOk].some((x) => x === false));
  const date = new Date().toISOString().slice(0, 10);
  const md = [
    "<!-- classifier:start -->",
    "## Classifier eval",
    "",
    `\`npm run eval:classifier\`, ${date}. Mode \`${env.llmMode}\`, model \`${env.chatModel}\`, level \`${LEVEL}\`, ${cases.length} cases from \`content/evals/classifier-cases.json\`. Scored after the deterministic overrides (what the app stores). Note text is matched without case and diacritics.`,
    "",
    "| Measure | Result |",
    "|---|---|",
    `| **Kind accuracy (overall)** | **${pct(overall, rows.length)}** |`,
    ...kinds.map((k) => {
      const of = rows.filter((r) => r.c.expectedKind === k);
      return `| kind \`${k}\` | ${pct(of.filter((r) => r.kindOk).length, of.length)} |`;
    }),
    `| Note slots match | ${count(rows, "slotsOk")} |`,
    `| Notes contain an expected word | ${count(rows, "containOk")} |`,
    `| Notes keep out a forbidden word (wrong claims not corrected) | ${count(rows, "mustNotOk")} |`,
    `| Retracted the right note | ${count(rows, "retractsOk")} |`,
    "",
    misses.length === 0 ? "No misses." : "Misses:",
    "",
    ...misses.map((r) => {
      const notes = r.out?.notes.map((n) => `[${n.slot}] ${n.text}`).join("; ") || "no notes";
      return `- "${r.c.message}" (${r.c.step}, slot ${r.c.slot}): expected \`${r.c.expectedKind}\`${r.c.expectedNoteSlots ? ` in ${r.c.expectedNoteSlots.join(", ")}` : ""}, got \`${r.out?.kind ?? "error"}\`: ${r.error ?? notes}`;
    }),
    "<!-- classifier:end -->",
  ].join("\n");

  const file = path.join(root, "docs/EVALS.md");
  const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "# Evals\n\nResults of the evals against the live gateway. Each section is rewritten by its script.\n";
  const next = /<!-- classifier:start -->[\s\S]*<!-- classifier:end -->/.test(old)
    ? old.replace(/<!-- classifier:start -->[\s\S]*<!-- classifier:end -->/, md)
    : `${old.trimEnd()}\n\n${md}\n`;
  fs.writeFileSync(file, next);
  console.log(`\nkind accuracy ${pct(overall, rows.length)}; written to docs/EVALS.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
