"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Cat, type CatExpression } from "@/components/Cat";
import { BackIcon, MicIcon, NotebookIcon, SendIcon } from "@/components/icons";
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

function CatBubble({ text, tone = "normal" }: { text: string; tone?: "normal" | "dizzy" }) {
  return (
    <div className="pop-in relative mr-10 self-start">
      <span className="absolute -left-2 top-3 size-4 rotate-45 border-b-2 border-l-2 border-foreground bg-white" aria-hidden />
      <p
        className={`relative rounded-2xl border-2 border-foreground bg-white px-4 py-3 text-lg leading-snug font-medium ${
          tone === "dizzy" ? "bg-violet-50" : ""
        }`}
        data-testid="cat-bubble"
      >
        {text}
      </p>
    </div>
  );
}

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
      setItems((prev) => [...prev, { kind: "cat", id: nextId(), text: bubble }]);
      setPhase("curious");
    } else {
      setItems((prev) => [...withoutTyping(prev), { kind: "cat", id: nextId(), text: bubble }]);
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
      setItems((prev) => [...prev, { kind: "cat", id: nextId(), text: result.lines.join(" ") }]);
      setSlots(result.slots);
      setReady(result.actions.includes("ready"));
      setPhase("curious");
    } else {
      setItems((prev) => [...prev, { kind: "refusal", id: nextId(), text: s.networkError }]);
    }
    setBusy(false);
  }

  return (
    // Column layout: header, chat (the only scroll container), footer. Nothing is positioned over the chat.
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b-2 border-foreground/10 pb-2" data-testid="teach-header">
        <div className="flex items-center justify-between gap-2 px-3 pt-3">
          <Link href="/path" aria-label={s.back} className="flex size-12 shrink-0 items-center justify-center rounded-full active:bg-black/5">
            <BackIcon className="size-8" />
          </Link>
          <span className="flex min-w-0 flex-col items-center gap-1">
            <span className="max-w-full truncate text-lg font-extrabold">
              {s.stepLabel(view.order)} · {view.name}
            </span>
            <SlotDots slots={slots} />
          </span>
          <button
            type="button"
            onClick={openSheet}
            data-testid="remind-me"
            data-pulse={remindPulse}
            className={`shrink-0 rounded-full border-2 border-foreground px-3 py-2 text-sm font-bold active:translate-y-0.5 ${
              remindPulse ? "pulse-ring bg-amber-300" : "bg-white"
            }`}
          >
            {s.remindMe}
          </button>
        </div>

        {compact ? (
          <div className="flex items-center gap-2 px-4">
            <Cat expression={expression} size={64} />
            <button
              type="button"
              onClick={() => setGoalOpen((o) => !o)}
              aria-expanded={goalOpen}
              className={`min-w-0 flex-1 rounded-2xl border-[3px] border-foreground bg-amber-100 px-3 py-2 text-left text-base leading-snug font-bold ${goalOpen ? "" : "truncate"}`}
              data-testid="goal"
            >
              {view.goal}
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center px-5">
            <Cat expression={expression} size={128} />
            <div className="mt-1 w-full rounded-2xl border-4 border-foreground bg-amber-100 px-4 py-3 text-center text-xl leading-snug font-bold" data-testid="goal">
              {view.goal}
            </div>
          </div>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4" data-testid="chat">
        {items.map((item) => {
          if (item.kind === "student")
            return (
              <p key={item.id} className="pop-in ml-12 self-end rounded-2xl rounded-br-sm bg-accent px-4 py-3 text-lg leading-snug font-medium text-white">
                {item.text}
              </p>
            );
          if (item.kind === "notes") return <NotesStrip key={item.id} notes={item.notes} />;
          if (item.kind === "cat") return <CatBubble key={item.id} text={item.text} />;
          if (item.kind === "refusal") return <CatBubble key={item.id} text={item.text} tone="dizzy" />;
          return (
            <p key={item.id} className="self-start rounded-2xl border-2 border-foreground/30 bg-white px-4 py-3 text-lg text-stone-500">
              {s.catThinking}
            </p>
          );
        })}
        <div ref={chatEndRef} />
      </div>

      <footer className="flex shrink-0 flex-col gap-2 border-t-4 border-foreground/10 bg-background px-3 pt-2 pb-4">
        {ready && (
          <Link
            href={`/step/${view.conceptId}/check`}
            data-testid="test-me"
            className="pop-in pulse-once rounded-2xl border-4 border-foreground bg-emerald-400 py-3 text-center text-2xl font-extrabold shadow-[0_5px_0_0_var(--foreground)] active:translate-y-1 active:shadow-none"
          >
            {s.testMe}
          </Link>
        )}
        {offerSkip && !ready && (
          <button
            type="button"
            onClick={() => void skipSlot()}
            disabled={busy}
            data-testid="skip"
            className="pop-in self-start rounded-full border-2 border-foreground bg-white px-4 py-1.5 text-base font-bold active:translate-y-0.5 disabled:opacity-40"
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
              className="block w-full resize-none rounded-2xl border-4 border-foreground bg-white px-3 pt-2 pb-6 text-lg leading-snug outline-none focus:border-accent"
            />
            <span className={`pointer-events-none absolute right-3 bottom-1.5 text-xs font-semibold ${text.length >= MAX_CHARS ? "text-red-600" : "text-stone-400"}`} data-testid="counter">
              {text.length}/{MAX_CHARS}
            </span>
          </div>
          {micSupported && (
            <button
              type="button"
              onClick={toggleMic}
              aria-label={recording ? s.micStop : s.mic}
              aria-pressed={recording}
              className={`flex size-14 shrink-0 items-center justify-center rounded-full border-4 border-foreground ${recording ? "pulse-ring bg-red-500 text-white" : "bg-white"}`}
            >
              <MicIcon className="size-7" />
            </button>
          )}
          <button
            type="submit"
            disabled={busy || text.trim().length === 0}
            aria-label={s.send}
            className="flex size-14 shrink-0 items-center justify-center rounded-full border-4 border-foreground bg-accent text-white disabled:opacity-40"
          >
            <SendIcon className="size-7" />
          </button>
        </form>
      </footer>

      {sheetOpen && (
        <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/40" role="dialog" aria-modal aria-labelledby="read-first-title">
          <div className="sheet-up flex max-h-[85%] flex-col gap-4 rounded-t-3xl bg-white px-6 pt-4 pb-8">
            <span className="mx-auto h-1.5 w-12 rounded-full bg-stone-300" aria-hidden />
            <h2 id="read-first-title" className="text-2xl font-extrabold">
              {s.readFirst}
            </h2>
            <p className="overflow-y-auto text-xl leading-relaxed" data-testid="source">
              {view.source}
            </p>
            <button
              type="button"
              onClick={closeSheet}
              className="rounded-2xl border-4 border-foreground bg-accent py-4 text-2xl font-extrabold text-white shadow-[0_5px_0_0_var(--foreground)] active:translate-y-1 active:shadow-none"
            >
              {s.understood}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
