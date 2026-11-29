/**
 * Pure note rules (no I/O). Notes are the cat's cleaned version of a claim; the student's raw
 * message is stored separately and never changed. Cleaning here only touches form, never meaning.
 */

export const MIN_NOTE_CHARS = 8;
export const MAX_NOTE_CHARS = 140;
export const MAX_NOTES_PER_MESSAGE = 3;

/** Trim, capitalize the first letter, end with a period when there is no end punctuation. */
export function tidyNote(raw: string): string {
  let note = raw.trim().replace(/\s+/g, " ");
  if (note.length > MAX_NOTE_CHARS) {
    // Cut at a word boundary; the ellipsis shows the cat stopped writing, it does not invent an ending.
    const cut = note.slice(0, MAX_NOTE_CHARS - 1);
    const space = cut.lastIndexOf(" ");
    note = `${(space > 40 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "")}…`;
  }
  if (note.length === 0) return note;
  note = note.charAt(0).toLocaleUpperCase("sk") + note.slice(1);
  if (!/[.!?…]$/.test(note)) note += ".";
  return note;
}

/** Case-insensitive, punctuation-insensitive key for duplicate detection. */
export function noteKey(note: string): string {
  return note
    .toLocaleLowerCase("sk")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Tidies the model's notes and applies the limits: drops notes under 8 characters, keeps at most 3,
 * and skips a note that the step already has as an active note (or that repeats within this message).
 */
export function finalizeNotes(raw: string[], existingActiveNotes: string[]): string[] {
  const seen = new Set(existingActiveNotes.map(noteKey));
  const out: string[] = [];
  for (const r of raw) {
    const note = tidyNote(r);
    if (note.length < MIN_NOTE_CHARS) continue;
    const key = noteKey(note);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(note);
    if (out.length === MAX_NOTES_PER_MESSAGE) break;
  }
  return out;
}

// ---- messages without a claim ----

const DONT_KNOW = /^(ja\s+)?(neviem|netuším|netusim|nevieme|netušíme|netusime|nevim|nwm)\b/;
/** Words that carry no claim on their own. */
const FILLER_WORDS = new Set([
  "neviem", "netuším", "netusim", "nevieme", "lebo", "no", "nooo", "noo", "ok", "okej", "hm", "hmm", "hmmm",
  "ahoj", "čau", "cau", "jasné", "jasne", "áno", "ano", "nie", "akože", "akoze", "proste", "teda", "tak", "že",
]);
/** Very rough Slovak verb shapes, only used for messages under 3 words. */
const VERB_LIKE = /^(je|sú|su|má|ma|majú|maju|ide|robí|robi)$|(uje|ujú|uju|ie|ia|í|ú|á|me|te|li|la|lo|l|ť|t)$/;

function words(text: string): string[] {
  return text
    .toLocaleLowerCase("sk")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** "neviem", "netuším", "nevieme"... at the start of a short message. */
export function isDontKnow(text: string): boolean {
  const w = words(text);
  return w.length > 0 && w.length <= 4 && DONT_KNOW.test(w.join(" "));
}

/** A greeting, "lebo..", "ok", "neviem": nothing the cat can write down. */
export function isNoClaim(text: string): boolean {
  const w = words(text);
  if (w.length === 0) return true;
  if (isDontKnow(text)) return true;
  const content = w.filter((x) => !FILLER_WORDS.has(x));
  if (content.length === 0) return true;
  // Short messages: a claim needs a verb-like word or two content words ("Rastlina dýcha"; "ahoj mica" has one).
  return w.length < 3 && content.length < 2 && !content.some((x) => VERB_LIKE.test(x));
}

// Emoji and pictographs, plus variation selectors and joiners.
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
const LEADING_FILLER = /^((nooo*|no|lebo|akože|akoze|proste|teda|tak|hm+|ok|okej)[\s,.!]+)+/i;

/** Mock cleaning: drop emojis, "akože", stretched "nooo" and leading fillers. Never touches the claim. */
export function stripFiller(text: string): string {
  return text
    .replace(EMOJI, "")
    .replace(/\b(akože|akoze)\b,?/gi, "")
    .replace(/\bno{3,}\b,?/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(LEADING_FILLER, "")
    .replace(/^[\s,.!]+/, "")
    .trim();
}

// ---- unfinished messages ----

/** Connectors that leave a sentence hanging when they are the last word. */
const TRAILING_CONNECTORS = new Set([
  "lebo", "pretože", "a", "ale", "že", "keď", "aby", "alebo", "takže", "ktorý", "ktorá", "ktoré", "potom", "napríklad",
]);

/**
 * Code rule (docs/DIALOGUE.md): a message looks unfinished when it has at most 3 words, ends with "..", "…",
 * "," or "-", or its last word is a connector. Only such a message may get "A? Dokonči to."
 */
export function looksUnfinished(text: string): boolean {
  const trimmed = text.trim();
  if (/(\.\.|…|,|-)$/.test(trimmed)) return true;
  const w = words(trimmed);
  if (w.length <= 3) return true;
  return TRAILING_CONNECTORS.has(w[w.length - 1]);
}

/** Words in a message, for the probe rule (at most 8 words). */
export function wordCount(text: string): number {
  return words(text).length;
}
