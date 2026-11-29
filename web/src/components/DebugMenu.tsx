"use client";

/**
 * Hidden debug panel (TASK4). Rendered only with NEXT_PUBLIC_DEBUG_TOOLS=1; its API 404s without DEBUG_TOOLS=1.
 * Opens by typing "debug" outside a text field, tapping the cat 5 times within 2 s, or ?debug=1. Esc closes.
 * Team tool, so it is in English and deliberately looks nothing like the app.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { CallTrace } from "@/server/ai/callLog";
import type { DebugState } from "@/server/debug/state";

const OPEN_KEY = "catDebugOpen";
const RESULT_KEY = "catDebugResult";
const FILL_KEY = "catDebugFill";
const TAPS = 5;
const TAP_WINDOW_MS = 2000;
const LEVELS = ["younger", "older", "advanced", "university"] as const;
const FILLS = ["none", "correct", "wrong"] as const;
type Fill = (typeof FILLS)[number];

function isTextField(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

async function api<T = { ok?: boolean; message?: string; href?: string }>(path: string, body?: unknown): Promise<T | null> {
  const res = await fetch(path, body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!res) return null;
  return (await res.json().catch(() => null)) as T | null;
}

function Btn({ children, onClick, active = false, disabled = false }: { children: React.ReactNode; onClick: () => void; active?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded border px-2 py-1 font-mono text-xs disabled:opacity-30 ${active ? "border-lime-300 bg-lime-300 text-black" : "border-lime-700 bg-neutral-900 text-lime-200 active:bg-lime-900"}`}
    >
      {children}
    </button>
  );
}

function Section({ title, children, open = true }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="border-t border-lime-900 py-2">
      <summary className="cursor-pointer font-bold tracking-wider text-lime-400 uppercase">{title}</summary>
      <div className="mt-2 flex flex-col gap-2">{children}</div>
    </details>
  );
}

export function DebugMenu() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<DebugState | null>(null);
  const [calls, setCalls] = useState<CallTrace[]>([]);
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [fill, setFill] = useState<Fill>("none");
  const [name, setName] = useState("Lea");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("older");
  const [expression, setExpression] = useState<string>("-");
  const typed = useRef("");
  const taps = useRef<number[]>([]);

  const show = useCallback(() => {
    sessionStorage.setItem(OPEN_KEY, "1");
    setOpen(true);
  }, []);
  const hide = useCallback(() => {
    sessionStorage.removeItem(OPEN_KEY);
    setOpen(false);
  }, []);

  // Openers. Reading sessionStorage and the URL only happens in the browser, after mount.
  useEffect(() => {
    const restore = setTimeout(() => {
      if (sessionStorage.getItem(OPEN_KEY) === "1" || new URLSearchParams(window.location.search).get("debug") === "1") show();
      setResult(sessionStorage.getItem(RESULT_KEY) ?? "");
      const f = sessionStorage.getItem(FILL_KEY);
      if (f && (FILLS as readonly string[]).includes(f)) setFill(f as Fill);
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return hide();
      if (isTextField(e.target) || isTextField(document.activeElement) || e.key.length !== 1) return;
      typed.current = (typed.current + e.key.toLowerCase()).slice(-5);
      if (typed.current === "debug") {
        typed.current = "";
        show();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest("[data-expression]")) return;
      const now = Date.now();
      taps.current = [...taps.current.filter((t) => now - t < TAP_WINDOW_MS), now];
      if (taps.current.length >= TAPS) {
        taps.current = [];
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick, true);
    return () => {
      clearTimeout(restore);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick, true);
    };
  }, [show, hide]);

  const refresh = useCallback(async () => {
    const [s, c] = await Promise.all([api<DebugState>("/api/debug/state"), api<{ calls: CallTrace[] }>("/api/debug/calls")]);
    if (s) {
      setState(s);
      if (s.cat) setLevel(s.cat.level);
    }
    setCalls(c?.calls ?? []);
  }, []);

  useEffect(() => {
    if (!open) return;
    const first = setTimeout(() => void refresh(), 0);
    // The cat's current expression comes from the page itself (data-expression on the cat).
    const readExpression = () => setExpression(document.querySelector("[data-expression]")?.getAttribute("data-expression") ?? "-");
    readExpression();
    const timer = setInterval(readExpression, 500);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [open, refresh]);

  /** Runs an action, keeps the result line, then reloads (or navigates) so the screen shows fresh data. */
  async function run(label: string, fn: () => Promise<{ message?: string; href?: string } | null>, reload = true) {
    setBusy(true);
    setResult(`${label}…`);
    const r = await fn();
    const line = r?.message ?? `Failed: ${label}`;
    setResult(line);
    sessionStorage.setItem(RESULT_KEY, line);
    setBusy(false);
    if (r?.href) window.location.assign(r.href);
    else if (reload && r) window.location.reload();
    else void refresh();
  }

  const cat = state?.cat;
  const cur = state?.current;

  async function teachText(conceptId: string, text: string, label: string) {
    if (!cat) return null;
    const r = await api<{ ok: boolean; kind?: string; refusal?: string; notes?: unknown[] }>(`/api/cats/${cat.id}/steps/${conceptId}/teach`, { text, pasted: false });
    if (!r) return null;
    return { message: r.ok ? `Done: ${label} -> kind=${r.kind}, ${r.notes?.length ?? 0} note(s)` : `Refused: ${r.refusal}` };
  }

  function chooseFill(f: Fill) {
    setFill(f);
    sessionStorage.setItem(FILL_KEY, f);
  }

  if (!open) return null;

  return (
    <div className="absolute inset-0 z-[100] overflow-y-auto bg-neutral-950/95 p-3 font-mono text-xs text-lime-200" role="dialog" aria-label="Debug" data-testid="debug-menu">
      <div className="sticky top-0 -mx-3 -mt-3 mb-2 flex items-center justify-between bg-neutral-950 px-3 py-2">
        <span className="font-bold text-lime-400">DEBUG</span>
        <span className="truncate px-2 text-amber-300" data-testid="debug-result">
          {result}
        </span>
        <Btn onClick={hide}>close ✕</Btn>
      </div>

      <Section title="1. State">
        {cat ? (
          <div className="grid grid-cols-[auto_1fr] gap-x-3">
            <span className="text-lime-500">cat</span>
            <span className="break-all">
              {cat.name} · {cat.level} · {cat.id}
            </span>
            <span className="text-lime-500">LLM</span>
            <span>
              mode={state.llmMode} cache={state.llmCache}
            </span>
            <span className="text-lime-500">expr</span>
            <span>{expression}</span>
            <span className="text-lime-500">notes</span>
            <span>
              {state.notes.active} active · {state.notes.inactive} inactive
            </span>
            <span className="text-lime-500">steps</span>
            <span>{state.steps.map((s) => `${s.order}:${s.status === "passed" ? "✓" : s.status === "current" ? "▶" : "·"}`).join(" ")}</span>
            <span className="text-lime-500">current</span>
            <span>{cur ? `step ${cur.order} ${cur.name}` : "none"}</span>
          </div>
        ) : (
          <p>No cat in this browser. LLM mode={state?.llmMode} cache={state?.llmCache}</p>
        )}
        {cur && (
          <ul>
            {cur.slots.map((s) => (
              <li key={s.id}>
                {s.id} <span className="text-amber-300">{s.status}</span> dk={s.dontKnowCount} cf={s.confusedCount}
              </li>
            ))}
          </ul>
        )}
        <p className="text-lime-600">switches: {state ? JSON.stringify(state.switches) : "-"}</p>
      </Section>

      <Section title="2. Reset">
        <div className="flex flex-wrap gap-2">
          <Btn disabled={busy} onClick={() => void run("reset everything", () => api("/api/debug/reset-all", {}))}>
            Reset everything
          </Btn>
          <Btn disabled={busy || !cur} onClick={() => void run("reset step", () => api("/api/debug/reset-step", {}))}>
            Reset this step
          </Btn>
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="debug-clock">
          {([1, 3, 7] as const).map((d) => (
            <Btn key={d} disabled={busy} onClick={() => void run(`clock +${d}`, () => api("/api/debug/clock", { addDays: d }))}>
              {d === 1 ? "Čas +1 deň" : d === 3 ? "+3 dni" : "+7 dní"}
            </Btn>
          ))}
          <Btn disabled={busy} onClick={() => void run("clock reset", () => api("/api/debug/clock", { reset: true }))}>
            Čas: reset
          </Btn>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-24 rounded border border-lime-700 bg-black px-2 py-1 text-lime-200"
            aria-label="cat name"
          />
          {LEVELS.map((l) => (
            <Btn key={l} active={level === l} onClick={() => setLevel(l)}>
              {l}
            </Btn>
          ))}
          <Btn disabled={busy} onClick={() => void run("new cat", () => api("/api/debug/new-cat", { name, level }))}>
            New cat
          </Btn>
        </div>
      </Section>

      <Section title="3. Jump">
        <div className="flex flex-wrap items-center gap-2">
          <span>fill earlier:</span>
          {FILLS.map((f) => (
            <Btn key={f} active={fill === f} onClick={() => chooseFill(f)}>
              {f}
            </Btn>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span>go to step:</span>
          {(state?.steps ?? []).map((s) => (
            <Btn key={s.id} disabled={busy || !cat} onClick={() => void run(`go to step ${s.order}`, () => api("/api/debug/goto-step", { n: s.order, fill }))}>
              {s.order}
            </Btn>
          ))}
          <Btn disabled={busy || !cat} onClick={() => void run("go to exam", () => api("/api/debug/goto-exam", { fill }))}>
            Final exam
          </Btn>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span>level:</span>
          {LEVELS.map((l) => (
            <Btn key={l} active={cat?.level === l} disabled={busy || !cat} onClick={() => void run(`level ${l}`, () => api("/api/debug/set-level", { level: l }))}>
              {l}
            </Btn>
          ))}
        </div>
      </Section>

      <Section title="4. Current step">
        {cur && cat ? (
          <>
            {cur.slots.map((s) => (
              <div key={s.id} className="flex flex-col gap-1 rounded border border-lime-900 p-2">
                <span>
                  <span className="text-amber-300">{s.id}</span> {s.ask}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Btn disabled={busy || !s.correct} onClick={() => void run(`send ✓ ${s.id}`, () => teachText(cur.conceptId, s.correct, `send ✓ ${s.id}`))}>
                    Send ✓
                  </Btn>
                  <Btn disabled={busy || !s.wrong} onClick={() => void run(`send ✗ ${s.id}`, () => teachText(cur.conceptId, s.wrong, `send ✗ ${s.id}`))}>
                    Send ✗
                  </Btn>
                  <Btn disabled={busy} onClick={() => void run(`inject ✓ ${s.id}`, () => api("/api/debug/inject", { slotId: s.id, variant: "correct" }))}>
                    Inject ✓
                  </Btn>
                  <Btn disabled={busy} onClick={() => void run(`inject ✗ ${s.id}`, () => api("/api/debug/inject", { slotId: s.id, variant: "wrong" }))}>
                    Inject ✗
                  </Btn>
                </div>
              </div>
            ))}
            <Btn
              disabled={busy}
              onClick={() =>
                void run("quick check", async () => {
                  const r = await api<{ ok: boolean; checkId?: string; score?: number; total?: number; error?: string }>(`/api/cats/${cat.id}/steps/${cur.conceptId}/check`, {});
                  if (!r) return null;
                  return r.ok ? { message: `Done: check ${r.score} / ${r.total}`, href: `/check/${r.checkId}` } : { message: `Failed: ${r.error}` };
                })
              }
            >
              Run quick check now
            </Btn>
          </>
        ) : (
          <p>No current step.</p>
        )}
        {cat && (state?.demoScript.length ?? 0) > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-lime-500">demo script</span>
            {state!.demoScript.map((d) => (
              <Btn key={d.index} disabled={busy} onClick={() => void run(d.label, () => teachText(d.step, d.text, d.label))}>
                {d.label}
              </Btn>
            ))}
          </div>
        )}
      </Section>

      <Section title="5. Switches">
        {state && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap gap-2">
              <Btn active={state.switches.allowPaste} onClick={() => void run("allow paste", () => api("/api/debug/switches", { allowPaste: !state.switches.allowPaste }), false)}>
                Allow paste
              </Btn>
              <Btn active={state.switches.skipReading} onClick={() => void run("skip reading", () => api("/api/debug/switches", { skipReading: !state.switches.skipReading }), false)}>
                Skip reading sheet
              </Btn>
              <Btn active={state.switches.showKeys} onClick={() => void run("answer keys", () => api("/api/debug/switches", { showKeys: !state.switches.showKeys }))}>
                Show answer keys
              </Btn>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span>LLM:</span>
              {([null, "live", "mock"] as const).map((m) => (
                <Btn key={String(m)} active={state.switches.llmMode === m} onClick={() => void run(`llm ${m ?? "env"}`, () => api("/api/debug/switches", { llmMode: m }), false)}>
                  {m ?? "env"}
                </Btn>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span>cache:</span>
              {([null, "off", "record", "replay"] as const).map((m) => (
                <Btn key={String(m)} active={state.switches.cacheMode === m} onClick={() => void run(`cache ${m ?? "env"}`, () => api("/api/debug/switches", { cacheMode: m }), false)}>
                  {m ?? "env"}
                </Btn>
              ))}
            </div>
          </div>
        )}
      </Section>

      <Section title="6. Last AI calls">
        <Btn onClick={() => void refresh()}>refresh</Btn>
        {calls.length === 0 && <p>None yet.</p>}
        {calls.map((c, i) => (
          <div key={`${c.at}-${i}`} className="rounded border border-lime-900 p-2" data-testid="debug-call">
            <p>
              <span className="text-amber-300">{c.kind}</span> · {c.latencyMs} ms · {c.source} · {c.ok ? "ok" : `error: ${c.error}`} · {new Date(c.at).toLocaleTimeString()}
            </p>
            {c.overrides.length > 0 && <p className="text-pink-300">overrides: {c.overrides.join("; ")}</p>}
            <pre className="mt-1 break-all whitespace-pre-wrap text-lime-300">{JSON.stringify(c.output, null, 1)}</pre>
          </div>
        ))}
      </Section>
    </div>
  );
}
