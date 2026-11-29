/** TASK8: the teacher app's data comes from SQL and game/stats.ts only, never from the LLM. */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { getDemoTopic, getSteps } from "@/server/content/topics";
import { resetDbForTests, type Db } from "@/server/db";
import * as repo from "@/server/db/repo";
import { loadClass } from "@/server/teacher/classData";
import { seedDemo } from "@/server/teacher/seed";

const SRC = path.resolve(import.meta.dirname, "..", "src");

function filesUnder(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? filesUnder(p) : /\.(ts|tsx)$/.test(d.name) ? [p] : [];
  });
}

/** Local imports of a file, resolved to paths under src (only "@/..." and relative ones). */
function localImports(file: string): string[] {
  const src = fs.readFileSync(file, "utf8");
  return [...src.matchAll(/from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)]
    .map((m) => m[1] ?? m[2])
    .flatMap((spec) => {
      if (spec.startsWith("@/")) return [path.join(SRC, spec.slice(2))];
      if (spec.startsWith(".")) return [path.resolve(path.dirname(file), spec)];
      return [];
    });
}

function resolve(p: string): string | undefined {
  for (const c of [p, `${p}.ts`, `${p}.tsx`, path.join(p, "index.ts")]) if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  return undefined;
}

describe("teacher app never uses the LLM", () => {
  const roots = [...filesUnder(path.join(SRC, "app", "teacher")), ...filesUnder(path.join(SRC, "server", "teacher"))];

  it("has files to check", () => {
    expect(roots.length).toBeGreaterThan(3);
  });

  it("no file under app/teacher or server/teacher imports from server/ai (directly or through other files)", () => {
    const ai = path.join(SRC, "server", "ai");
    const seen = new Set<string>();
    const stack = roots.map((f) => ({ file: f, via: [path.relative(SRC, f)] }));
    const bad: string[] = [];
    while (stack.length) {
      const { file, via } = stack.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const src = fs.readFileSync(file, "utf8");
      if (/from\s+["']openai["']/.test(src)) bad.push(via.join(" -> ") + " -> openai");
      for (const imp of localImports(file)) {
        if (imp.startsWith(ai)) {
          bad.push([...via, path.relative(SRC, imp)].join(" -> "));
          continue;
        }
        const r = resolve(imp);
        if (r) stack.push({ file: r, via: [...via, path.relative(SRC, r)] });
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("loadClass", () => {
  let db: Db;
  beforeEach(() => {
    db = resetDbForTests();
  });

  it("is undefined without the class", () => {
    expect(loadClass(db)).toBeUndefined();
  });

  it("summarizes the seeded class and shows a live cat", () => {
    seedDemo(db);
    const live = repo.createCat(db, "Živá", getSteps(getDemoTopic()).map((s) => s.id));
    const c = loadClass(db)!;
    expect(c.students).toHaveLength(25);
    expect(c.students.find((s) => s.catId === live.id)).toMatchObject({ live: true, display: "Naživo · Živá", passed: 0 });
    expect(c.histogram.n).toBe(17);
    expect(c.withoutExam).toBe(8); // 7 who stopped and the live cat
    expect(c.examTotal).toBe(8);
    expect(c.forTomorrow).toHaveLength(3);
    expect(c.misconceptions.length).toBeGreaterThanOrEqual(5);
    expect(c.misconceptions[0].examples.length).toBeGreaterThan(0);
    expect(c.selfCorrections.corrected).toBeGreaterThan(0);
    expect(c.students.some((s) => s.risk)).toBe(true);
    expect(c.activity).toHaveLength(14);
    expect(c.activity.reduce((a, d) => a + d.count, 0)).toBeGreaterThan(50);
    expect(c.questionStats.find((q) => q.questionId === "k1a")!.students).toBe(23); // every simulated student who checked step 1, and no Lea
  });
});
