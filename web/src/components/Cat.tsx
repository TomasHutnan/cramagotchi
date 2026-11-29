import Image from "next/image";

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
 * Expressions that have their own PNG in `public/cat/`. Every other expression shows `idle.png` with a CSS motion
 * (`.cat-m-<expression>` in globals.css). When the designer adds `<expression>.png`, add its name here; nothing else changes.
 */
export const CAT_ART: readonly CatExpression[] = ["idle"];

/** Natural size of the cat PNGs (1× exports; 3× exports with the same aspect need no change). */
const ART_SIZE = { cat: { w: 351, h: 428 }, path: { w: 211, h: 238 } } as const;

export function catArtSrc(expression: CatExpression): string {
  return `/cat/${CAT_ART.includes(expression) ? expression : "idle"}.png`;
}

/**
 * The cat. `size` is the height in px. `variant="path"` is the small 3/4 view that stands on the current path node.
 * Change `motionKey` to replay a one-shot motion (for example `gotit` on every tap).
 */
export function Cat({
  expression = "idle",
  size = 160,
  variant = "cat",
  preload = false,
  motionKey,
}: {
  expression?: CatExpression;
  size?: number;
  variant?: "cat" | "path";
  preload?: boolean;
  motionKey?: number | string;
}) {
  const art = ART_SIZE[variant];
  const width = Math.round((size * art.w) / art.h);
  const src = variant === "path" ? "/cat/path.png" : catArtSrc(expression);
  return (
    <figure className="flex flex-col items-center" data-expression={expression} style={{ width, height: size }}>
      <span key={motionKey} className={`cat-motion cat-m-${expression} block h-full w-full`}>
        <Image src={src} alt="" width={art.w} height={art.h} preload={preload} draggable={false} className="h-full w-full select-none object-contain" />
      </span>
    </figure>
  );
}
