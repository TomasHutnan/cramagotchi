"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Cat } from "@/components/Cat";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
import { t } from "@/lib/i18n";

/** Name screen: the Home look without the header. */
export function NameCat() {
  const s = t();
  const router = useRouter();
  const [name, setName] = useState("");
  const [level, setLevel] = useState<(typeof s.grades)[number]["level"]>("older");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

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
      <Stage className="flex min-h-0 flex-1 items-end justify-center pb-4">
        <Cat expression={name.trim() ? "gotit" : "idle"} size={300} preload />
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
