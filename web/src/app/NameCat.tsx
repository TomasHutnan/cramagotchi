"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Cat } from "@/components/Cat";
import { LockIcon } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
import { t } from "@/lib/i18n";

const CARD_W = 260;
const GAP = 16;

/** Name screen: a pet carousel on the orange stage (Lea selectable, the rest "Čoskoro"), the name field and the grade chips. */
export function NameCat({ petArt = [] }: { petArt?: string[] }) {
  const s = t();
  const router = useRouter();
  const [name, setName] = useState<string>(s.defaultName);
  const [level, setLevel] = useState<(typeof s.grades)[number]["level"]>("older");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [index, setIndex] = useState(0);
  const [shaking, setShaking] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  function onScroll() {
    const el = trackRef.current;
    if (el) setIndex(Math.max(0, Math.min(s.pets.length - 1, Math.round(el.scrollLeft / (CARD_W + GAP)))));
  }

  function go(i: number) {
    trackRef.current?.scrollTo({ left: i * (CARD_W + GAP), behavior: "smooth" });
  }

  function shake(id: string) {
    setShaking(null);
    requestAnimationFrame(() => setShaking(id));
    setTimeout(() => setShaking((cur) => (cur === id ? null : cur)), 300);
  }

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(false);
    const res = await fetch("/api/cats", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name.trim(), level }),
    }).catch(() => null);
    if (res?.ok) {
      router.replace("/home");
      router.refresh();
    } else {
      setBusy(false);
      setError(true);
    }
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Stage className="flex min-h-0 flex-1 flex-col justify-end gap-3 pb-4">
        <Image src="/wordmark.png" alt="Cramagotchi" width={220} height={71} priority className="mx-auto" data-testid="wordmark" />
        <div
          ref={trackRef}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          style={{ paddingInline: `calc(50% - ${CARD_W / 2}px)` }}
          role="listbox"
          aria-label={s.petPicker}
          data-testid="pet-carousel"
        >
          {s.pets.map((pet, i) => {
            const selectable = pet.id === "lea";
            return (
              <button
                key={pet.id}
                type="button"
                role="option"
                aria-selected={selectable}
                aria-disabled={!selectable}
                onClick={() => (selectable ? go(i) : shake(pet.id))}
                data-testid="pet-card"
                data-pet={pet.id}
                className={`relative flex shrink-0 snap-center flex-col items-center justify-end rounded-[28px] pb-3 ${
                  selectable ? "bg-white/25 ring-4 ring-primary" : "bg-black/10"
                } ${shaking === pet.id ? "shake" : ""}`}
                style={{ width: CARD_W, height: 300 }}
              >
                {selectable ? (
                  <Cat expression={name.trim() ? "gotit" : "idle"} size={240} preload />
                ) : petArt.includes(pet.id) ? (
                  <Image src={`/pets/${pet.id}.png`} alt="" width={220} height={220} className="mb-4 opacity-70 grayscale" />
                ) : (
                  <span className="mb-8 flex size-40 items-center justify-center rounded-full bg-outline/80 text-8xl font-black text-white/80" aria-hidden>
                    ?
                  </span>
                )}
                <span className="mt-1 text-2xl font-black text-white uppercase drop-shadow-[0_2px_0_rgb(0_0_0/0.2)]">{pet.name}</span>
                {!selectable && (
                  <span className="absolute top-3 right-3 flex items-center gap-1 rounded-full bg-locked-circle px-3 py-1 text-sm font-black text-text-muted uppercase">
                    <LockIcon className="size-4" />
                    {s.comingSoon}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex justify-center gap-2" aria-hidden data-testid="pet-dots">
          {s.pets.map((pet, i) => (
            <span key={pet.id} className={`block h-2.5 rounded-full transition-all ${i === index ? "w-6 bg-white" : "w-2.5 bg-white/50"}`} />
          ))}
        </div>
      </Stage>
      <form onSubmit={start} className="flex shrink-0 flex-col gap-4 bg-band px-6 pt-5 pb-8">
        <label htmlFor="cat-name" className="text-center text-3xl font-black text-name">
          {s.nameQuestion}
        </label>
        <input
          id="cat-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={s.namePlaceholder}
          maxLength={30}
          autoComplete="off"
          className="h-16 w-full rounded-[20px] border-[3px] border-bar-track bg-white px-5 text-center text-2xl font-extrabold text-outline outline-none placeholder:text-text-muted focus:border-primary-side"
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{s.gradeQuestion}</legend>
          <div className="flex flex-wrap justify-center gap-2" role="radiogroup" aria-label={s.gradeQuestion}>
            {s.grades.map((g) => (
              <button
                key={g.level}
                type="button"
                role="radio"
                aria-checked={level === g.level}
                data-level={g.level}
                onClick={() => setLevel(g.level)}
                className={`rounded-full border-[3px] px-4 py-2 text-lg font-extrabold transition active:translate-y-0.5 ${
                  level === g.level ? "border-primary-side bg-primary text-primary-text" : "border-bar-track bg-white text-name"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </fieldset>
        {error && <p className="text-center text-lg text-wrong">{s.networkError}</p>}
        <Button type="submit" block disabled={!name.trim() || busy} className="mt-1">
          {s.start}
        </Button>
      </form>
    </main>
  );
}
