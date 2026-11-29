export const CAT_EXPRESSIONS = [
  "idle",
  "listening",
  "thinking",
  "gotit",
  "curious",
  "dizzy",
  "happy",
  "sad",
  "shrug",
  "proud",
] as const;
export type CatExpression = (typeof CAT_EXPRESSIONS)[number];

/**
 * Placeholder black cat until the art lands in `public/cat/<expression>.png`.
 * The expression name is shown under it so the designer and the team can check every state.
 */
export function Cat({ expression = "idle", size = 160 }: { expression?: CatExpression; size?: number }) {
  const eyes: Record<CatExpression, React.ReactNode> = {
    idle: <><circle cx="38" cy="52" r="5" fill="#f5d142" /><circle cx="62" cy="52" r="5" fill="#f5d142" /></>,
    listening: <><circle cx="38" cy="52" r="7" fill="#f5d142" /><circle cx="62" cy="52" r="7" fill="#f5d142" /></>,
    thinking: <><path d="M32 52h12M56 52h12" stroke="#f5d142" strokeWidth="4" strokeLinecap="round" /></>,
    gotit: <><path d="M32 54q6-7 12 0M56 54q6-7 12 0" stroke="#f5d142" strokeWidth="4" fill="none" strokeLinecap="round" /></>,
    curious: <><circle cx="38" cy="52" r="7" fill="#f5d142" /><circle cx="62" cy="52" r="4" fill="#f5d142" /></>,
    dizzy: <><path d="M33 47l10 10M43 47l-10 10M57 47l10 10M67 47l-10 10" stroke="#f5d142" strokeWidth="3.5" strokeLinecap="round" /></>,
    happy: <><path d="M32 54q6-7 12 0M56 54q6-7 12 0" stroke="#f5d142" strokeWidth="4" fill="none" strokeLinecap="round" /></>,
    sad: <><path d="M32 50q6 6 12 0M56 50q6 6 12 0" stroke="#f5d142" strokeWidth="4" fill="none" strokeLinecap="round" /></>,
    shrug: <><circle cx="38" cy="52" r="5" fill="#f5d142" /><circle cx="62" cy="52" r="5" fill="#f5d142" /></>,
    proud: <><path d="M32 52h12M56 52h12" stroke="#f5d142" strokeWidth="4" strokeLinecap="round" /></>,
  };
  const animate = expression === "dizzy" ? "cat-wobble" : expression === "thinking" ? "cat-think" : "cat-bob";
  return (
    <figure className="flex flex-col items-center" data-expression={expression}>
      <svg width={size} height={size} viewBox="0 0 100 100" className={animate} aria-hidden>
        <ellipse cx="50" cy="94" rx="28" ry="4" fill="#000" opacity="0.12" />
        <path d="M20 40 L24 12 L42 28 Q50 26 58 28 L76 12 L80 40 Q88 56 82 72 Q74 90 50 90 Q26 90 18 72 Q12 56 20 40 Z" fill="#1c1a1f" />
        <path d="M26 20 L28 32 L36 27 Z M74 20 L72 32 L64 27 Z" fill="#e88aa0" />
        {eyes[expression]}
        <path d="M47 62 L53 62 L50 66 Z" fill="#e88aa0" />
        <path d="M30 64 L14 60 M30 68 L14 70 M70 64 L86 60 M70 68 L86 70" stroke="#777" strokeWidth="1.2" />
      </svg>
      <figcaption className="mt-1 text-[11px] uppercase tracking-widest text-neutral-400">{expression}</figcaption>
    </figure>
  );
}
