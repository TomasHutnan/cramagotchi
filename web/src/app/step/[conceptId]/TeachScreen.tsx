"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Cat, type CatExpression } from "@/components/Cat";
import { CodeBlock } from "@/components/CodeBlock";
import { BackIcon, MicIcon, NotebookIcon, SendIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Stage } from "@/components/ui/Stage";
import { t } from "@/lib/i18n";
import type { TeachResult } from "@/server/ai/teach";
import type { ChatItem, StepSlotView, StepView } from "@/server/stepView";

const MAX_CHARS = 300;
/** One input event that adds more than this many characters (and is not the mic) counts as a paste. */
const PASTE_JUMP = 40;
const MIC_MAX_MS = 20_000;
const FOLLOW_UP_DELAY_MS = 1100;
const REMIND_PULSE_MS = 3000;

type Phase = "idle" | "thinking" | "gotit" | "curious" | "dizzy";
type LocalItem = ChatItem | { kind: "refusal"; id: string; text: string } | { kind: "typing"; id: string };

// Minimal Web Speech API types (Chrome ships it as webkitSpeechRecognition).
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}
type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const noSubscribe = () => () => {};

let localId = 0;
const nextId = () => `local-${++localId}`;

function NotesStrip({ notes }: { notes: { id: string; text: string; active: boolean }[] }) {
  const s = t();
  return (
    <div className="pop-in paper mr-6 rounded-md border border-amber-200 px-4 pt-2 pb-3 shadow-[2px_3px_0_0_rgb(0_0_0/0.12)] -rotate-[0.6deg]" data-testid="notes">
      <p className="flex items-center gap-2 text-sm font-semibold text-stone-500">
        <NotebookIcon className="size-5" />
        {s.writingDown}
      </p>
      <ul>
        {notes.map((n) => (
          <li key={n.id} className={`hand text-[26px] ${n.active ? "" : "line-through opacity-50"}`}>
            {n.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SlotDots({ slots }: { slots: StepSlotView[] }) {
  const s = t();
  const done = slots.filter((x) => x.status === "answered" || x.status === "skipped").length;
  return (
    <span className="flex items-center gap-1.5" role="img" aria-label={s.slotProgress(done, slots.length)} data-testid="slot-dots">
      {slots.map((x) => (
        <span
          key={x.id}
          data-status={x.status}
          className={`relative block size-3.5 rounded-full border-2 border-foreground ${
            x.status === "answered" ? "bg-foreground" : x.status === "probing" ? "bg-amber-300 ring-2 ring-amber-400 ring-offset-1" : "bg-white"
          } ${x.status === "skipped" ? "opacity-60" : ""}`}
        >
          {x.status === "skipped" && (
            <span className="absolute top-1/2 left-1/2 h-0.5 w-4 -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-foreground" aria-hidden />
          )}
        </span>
      ))}
    </span>
  );
}

function CatBubble({ text, tone = "normal", code }: { text: string; tone?: "normal" | "dizzy"; code?: string }) {
  return (
    <div className={`pop-in relative self-start ${code ? "mr-0 w-full" : "mr-10"}`}>
      <span className="absolute -left-2 top-3 size-4 rotate-45 border-b-2 border-l-2 border-outline bg-white" aria-hidden />
      <p
        className={`relative rounded-[20px] border-2 border-outline bg-white px-4 py-3 text-lg leading-snug font-bold text-outline ${
          tone === "dizzy" ? "bg-violet-50" : ""
        }`}
        data-testid="cat-bubble"
      >
        {text}
      </p>
      {code && <CodeBlock code={code} className="mt-2" />}
    </div>
  );
}

/** The slot the cat asks now (open or in a follow-up). */
const askedSlot = (slots: StepSlotView[]) => slots.find((x) => x.status === "open" || x.status === "probing");

export function TeachScreen({ view }: { view: StepView }) {
  const s = t();
  const [items, setItems] = useState<LocalItem[]>(view.chat);
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>(view.chat.length > 0 ? "curious" : "idle");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(view.ready);
  const [slots, setSlots] = useState(view.slots);
  const [offerSkip, setOfferSkip] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(!view.sourceSeen);
  // "Najprv si prečítaj" on the first visit, "Pripomienka" when "Pripomeň mi" opens it.
  const [sheetTitle, setSheetTitle] = useState(s.readFirst);
  const [sourceSeen, setSourceSeen] = useState(view.sourceSeen);
  // Server render: no mic. Browser: shown only when the Web Speech API exists.
  const micSupported = useSyncExternalStore(
    noSubscribe,
    () => getSpeechCtor() !== undefined,
    () => false,
  );
  const [recording, setRecording] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [remindPulse, setRemindPulse] = useState(false);
  // Once the student has said something, the header shrinks so the chat gets the room.
  const compact = items.some((i) => i.kind === "student");

  const pastedRef = useRef(false);
  // A code block goes under the cat's bubble only when the question moves to a slot with code.
  const askedRef = useRef<string | null>(askedSlot(view.slots)?.id ?? null);
  function codeFor(next: StepSlotView[]): string | undefined {
    const cur = askedSlot(next);
    const code = cur && cur.id !== askedRef.current ? cur.code : undefined;
    askedRef.current = cur?.id ?? null;
    return code;
  }
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const micTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Block bodies on purpose: an effect must return nothing or a cleanup function.
  useEffect(() => {
    return () => recRef.current?.stop();
  }, []);
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items]);

  const expression: CatExpression =
    recording || (focused && text.length > 0 && phase !== "thinking") ? "listening" : phase;

  function openSheet() {
    stopMic();
    inputRef.current?.blur();
    setSheetTitle(s.reminder);
    setSheetOpen(true);
  }

  function closeSheet() {
    setSheetOpen(false);
    if (!sourceSeen) {
      setSourceSeen(true);
      void fetch(`/api/cats/${view.catId}/steps/${view.conceptId}/source-seen`, { method: "POST" });
    }
  }

  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const next = e.target.value.slice(0, MAX_CHARS);
    const inputType = (e.nativeEvent as InputEvent).inputType ?? "";
    if (inputType === "insertFromPaste" || inputType === "insertFromDrop" || next.length - text.length > PASTE_JUMP) {
      pastedRef.current = true;
    }
    if (next.length === 0) pastedRef.current = false;
    setText(next);
  }

  function stopMic() {
    if (micTimerRef.current) clearTimeout(micTimerRef.current);
    recRef.current?.stop();
  }

  function toggleMic() {
    if (recording) return stopMic();
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "sk-SK";
    rec.interimResults = true;
    rec.continuous = true;
    const base = text.length > 0 && !text.endsWith(" ") ? `${text} ` : text;
    // Voice text is set from code, not from an input event, so it never trips the paste flag.
    rec.onresult = (ev) => {
      let heard = "";
      for (let i = 0; i < ev.results.length; i++) heard += ev.results[i][0].transcript;
      setText((base + heard).slice(0, MAX_CHARS));
    };
    rec.onend = () => {
      if (micTimerRef.current) clearTimeout(micTimerRef.current);
      recRef.current = null;
      setRecording(false);
    };
    rec.onerror = () => rec.stop();
    recRef.current = rec;
    rec.start();
    setRecording(true);
    micTimerRef.current = setTimeout(() => rec.stop(), MIC_MAX_MS);
  }

  async function send() {
    const message = text;
    if (busy || message.trim().length === 0) return;
    stopMic();
    const pasted = pastedRef.current;
    setBusy(true);
    setPhase("thinking");
    const studentItem: LocalItem = { kind: "student", id: nextId(), text: message.trim() };
    const typing: LocalItem = { kind: "typing", id: nextId() };
    // A refusal bubble is temporary: the next message replaces it.
    setItems((prev) => [...prev.filter((i) => i.kind !== "refusal"), studentItem, typing]);
    setText("");
    pastedRef.current = false;

    let result: TeachResult | null = null;
    try {
      const res = await fetch(`/api/cats/${view.catId}/steps/${view.conceptId}/teach`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: message, pasted }),
      });
      result = (await res.json()) as TeachResult;
    } catch {
      result = null;
    }

    const withoutTyping = (prev: LocalItem[]) => prev.filter((i) => i.id !== typing.id);
    if (!result || (!result.ok && !("line" in result))) {
      setItems((prev) => [...withoutTyping(prev), { kind: "refusal", id: nextId(), text: s.networkError }]);
      setPhase("idle");
      setBusy(false);
      return;
    }
    if (!result.ok) {
      // Refused: nothing was stored, so the student's bubble goes away and the cat answers.
      const line = result.line;
      const dizzy = result.refusal === "pasted" || result.refusal === "tooLong";
      setItems((prev) => [...withoutTyping(prev).filter((i) => i.id !== studentItem.id), { kind: "refusal", id: nextId(), text: line }]);
      if (!dizzy) setText(message);
      setPhase(dizzy ? "dizzy" : "curious");
      setBusy(false);
      return;
    }

    const ok = result;
    if (ok.actions.includes("pulseRemind")) {
      // The cat only points to the reading ("Pripomeň mi"); it explains nothing itself.
      setRemindPulse(true);
      setTimeout(() => setRemindPulse(false), REMIND_PULSE_MS);
    }
    const bubble = ok.lines.join(" ");
    const code = codeFor(ok.slots);
    if (ok.retracted.length > 0) {
      // The cat crosses out the notes the student took back; they stay visible, struck through.
      const gone = new Set(ok.retracted);
      setItems((prev) =>
        prev.map((i) => (i.kind === "notes" ? { ...i, notes: i.notes.map((n) => (gone.has(n.id) ? { ...n, active: false } : n)) } : i)),
      );
    }
    if (ok.notes.length > 0) {
      setItems((prev) => [
        ...withoutTyping(prev),
        { kind: "notes", id: nextId(), notes: ok.notes.map((e) => ({ id: e.id, text: e.text, active: true })) },
      ]);
      setPhase("gotit");
      await new Promise((r) => setTimeout(r, FOLLOW_UP_DELAY_MS));
      setItems((prev) => [...prev, { kind: "cat", id: nextId(), text: bubble, code }]);
      setPhase("curious");
    } else {
      setItems((prev) => [...withoutTyping(prev), { kind: "cat", id: nextId(), text: bubble, code }]);
      setPhase(ok.expression === "gotit" ? "curious" : ok.expression === "idle" ? "idle" : ok.expression);
    }
    // "lost": the cat could not use the message; the text goes back into the input, so one tap sends it again.
    if (ok.actions.includes("refill")) setText(message);
    setSlots(ok.slots);
    setOfferSkip(ok.actions.includes("offerSkip"));
    setReady(ok.actions.includes("ready"));
    setBusy(false);
  }

  async function skipSlot() {
    if (busy) return;
    stopMic();
    setBusy(true);
    setOfferSkip(false);
    const res = await fetch(`/api/cats/${view.catId}/steps/${view.conceptId}/skip`, { method: "POST" }).catch(() => null);
    const result = res ? ((await res.json().catch(() => null)) as TeachResult | null) : null;
    if (result?.ok) {
      setItems((prev) => [...prev, { kind: "cat", id: nextId(), text: result.lines.join(" "), code: codeFor(result.slots) }]);
      setSlots(result.slots);
      setReady(result.actions.includes("ready"));
      setPhase("curious");
    } else {
      setItems((prev) => [...prev, { kind: "refusal", id: nextId(), text: s.networkError }]);
    }
    setBusy(false);
  }

  return (
    // Column layout: header, the stage with the cat, then the chat sheet (the only scroll container) with the input bar.
    <main className="relative flex min-h-0 flex-1 flex-col bg-sheet">
      <header className="z-10 flex shrink-0 items-center gap-2 bg-header px-3 py-3 shadow-[0_2px_0_rgb(0_0_0/0.06)]" data-testid="teach-header">
        <Link href={`/path/${view.topicId}`} aria-label={s.back} className="flex size-11 shrink-0 items-center justify-center rounded-full text-name active:bg-black/10">
          <BackIcon className="size-8" />
        </Link>
        <span className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
          <span className="max-w-full truncate text-lg leading-tight font-black text-name">
            {s.stepLabel(view.order)} · {view.name}
          </span>
          <SlotDots slots={slots} />
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={openSheet}
          data-testid="remind-me"
          data-pulse={remindPulse}
          className={`normal-case tracking-normal ${remindPulse ? "pulse-ring" : ""}`}
        >
          {s.remindMe}
        </Button>
      </header>

      <Stage className={`shrink-0 px-4 ${compact ? "pt-2 pb-9" : "pt-3 pb-10"}`}>
        {compact ? (
          <div className="flex items-center gap-2">
            <Cat expression={expression} size={64} />
            <button
              type="button"
              onClick={() => setGoalOpen((o) => !o)}
              aria-expanded={goalOpen}
              className={`relative min-w-0 flex-1 rounded-[20px] border-2 border-outline bg-white px-3 py-2 text-left text-base leading-snug font-extrabold text-outline ${goalOpen ? "" : "truncate"}`}
              data-testid="goal"
            >
              {view.goal}
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="relative w-full" data-testid="goal">
              <p className="rounded-[20px] border-2 border-outline bg-white px-4 py-3 text-center text-xl leading-snug font-extrabold text-outline">{view.goal}</p>
              <span className="absolute -bottom-2 left-1/2 size-4 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-outline bg-white" aria-hidden />
            </div>
            <Cat expression={expression} size={150} preload />
          </div>
        )}
      </Stage>

      <section className="relative -mt-7 flex min-h-0 flex-1 flex-col rounded-t-[28px] bg-sheet shadow-[0_-6px_20px_rgb(0_0_0/0.12)]">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-5 pb-4" data-testid="chat">
          {items.map((item) => {
            if (item.kind === "student")
              return (
                <p key={item.id} className="pop-in ml-12 self-end rounded-[20px] rounded-br-md bg-student-bubble px-4 py-3 text-lg leading-snug font-bold text-outline">
                  {item.text}
                </p>
              );
            if (item.kind === "notes") return <NotesStrip key={item.id} notes={item.notes} />;
            if (item.kind === "cat") return <CatBubble key={item.id} text={item.text} code={item.code} />;
            if (item.kind === "refusal") return <CatBubble key={item.id} text={item.text} tone="dizzy" />;
            return (
              <p key={item.id} className="self-start rounded-[20px] border-2 border-outline/30 bg-white px-4 py-3 text-lg text-text-muted">
                {s.catThinking}
              </p>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        <footer className="flex shrink-0 flex-col gap-3 border-t-2 border-black/5 px-3 pt-3 pb-4">
          {ready && (
            <Button href={`/step/${view.conceptId}/check`} block data-testid="test-me" className="pop-in pulse-once">
              {s.testMe}
            </Button>
          )}
          {offerSkip && !ready && (
            <button
              type="button"
              onClick={() => void skipSlot()}
              disabled={busy}
              data-testid="skip"
              className="btn-dashed pop-in self-start rounded-full px-4 py-1 text-base font-extrabold disabled:opacity-40"
            >
              {s.skip}
            </button>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="flex items-end gap-2"
          >
            <div className="relative flex-1">
              <textarea
                ref={inputRef}
                value={text}
                onChange={onChange}
                onPaste={() => (pastedRef.current = true)}
                onFocus={() => {
                  setFocused(true);
                  setSheetOpen(false);
                }}
                onBlur={() => setFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                maxLength={MAX_CHARS}
                rows={2}
                enterKeyHint="send"
                placeholder={s.inputPlaceholder}
                aria-label={s.inputPlaceholder}
                className="block w-full resize-none rounded-[20px] border-[3px] border-bar-track bg-white px-3 pt-2 pb-6 text-lg leading-snug text-outline outline-none focus:border-primary-side"
              />
              <span
                className={`pointer-events-none absolute right-3 bottom-1.5 text-xs font-extrabold ${text.length >= MAX_CHARS ? "text-wrong" : "text-text-muted"}`}
                data-testid="counter"
              >
                {text.length}/{MAX_CHARS}
              </span>
            </div>
            {micSupported && (
              <button
                type="button"
                onClick={toggleMic}
                aria-label={recording ? s.micStop : s.mic}
                aria-pressed={recording}
                className={`btn-3d btn-secondary flex size-14 shrink-0 items-center justify-center rounded-full ${recording ? "pulse-ring !bg-wrong !text-white" : ""}`}
              >
                <MicIcon className="size-7" />
              </button>
            )}
            <button
              type="submit"
              disabled={busy || text.trim().length === 0}
              aria-label={s.send}
              className="btn-3d btn-primary flex size-14 shrink-0 items-center justify-center rounded-full"
            >
              <SendIcon className="size-7" />
            </button>
          </form>
        </footer>
      </section>

      <Sheet open={sheetOpen} onClose={closeSheet} title={sheetTitle} labelledBy="read-first-title" testId="reading-sheet">
        <div className="flex flex-col gap-5">
          <p className="text-xl leading-relaxed font-bold text-outline" data-testid="source">
            {view.source}
          </p>
          <Button block onClick={closeSheet}>
            {s.understood}
          </Button>
        </div>
      </Sheet>
    </main>
  );
}
