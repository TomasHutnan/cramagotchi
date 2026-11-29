"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Cat } from "@/components/Cat";
import { t } from "@/lib/i18n";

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
      router.replace("/path");
      router.refresh();
    } else {
      setBusy(false);
      setError(true);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-8">
      <Cat expression={name.trim() ? "gotit" : "idle"} size={230} />
      <form onSubmit={start} className="flex w-full flex-col gap-5">
        <label htmlFor="cat-name" className="text-center text-3xl font-extrabold">
          {s.nameQuestion}
        </label>
        <input
          id="cat-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={s.namePlaceholder}
          maxLength={30}
          autoComplete="off"
          className="w-full rounded-2xl border-4 border-foreground bg-white px-5 py-4 text-center text-2xl font-bold outline-none focus:border-accent"
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-center text-xl font-bold text-stone-600">{s.gradeQuestion}</legend>
          <div className="flex flex-wrap justify-center gap-2" role="radiogroup" aria-label={s.gradeQuestion}>
            {s.grades.map((g) => (
              <button
                key={g.level}
                type="button"
                role="radio"
                aria-checked={level === g.level}
                data-level={g.level}
                onClick={() => setLevel(g.level)}
                className={`rounded-full border-4 px-4 py-2 text-lg font-bold transition active:translate-y-0.5 ${
                  level === g.level ? "border-foreground bg-amber-300" : "border-foreground/30 bg-white text-stone-600"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </fieldset>
        {error && <p className="text-center text-lg text-red-700">{s.networkError}</p>}
        <button
          type="submit"
          disabled={!name.trim() || busy}
          className="rounded-2xl border-4 border-foreground bg-accent py-4 text-2xl font-extrabold text-white shadow-[0_5px_0_0_var(--foreground)] transition active:translate-y-1 active:shadow-none disabled:opacity-40"
        >
          {s.start}
        </button>
      </form>
    </main>
  );
}
