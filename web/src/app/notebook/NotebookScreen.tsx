"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BackIcon } from "@/components/icons";
import { t } from "@/lib/i18n";
import type { NotebookPage } from "@/server/notebookView";

export function NotebookScreen({ catName, pages }: { catName: string; pages: NotebookPage[] }) {
  const s = t();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);

  // Back to the screen that opened the notebook (Home, Topics, Path), or Home when there is none.
  function back() {
    if (window.history.length > 1) router.back();
    else router.push("/home");
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 px-3 py-3">
        <button type="button" onClick={back} aria-label={s.back} className="flex size-12 items-center justify-center rounded-full active:bg-black/5">
          <BackIcon className="size-8" />
        </button>
        <h1 className="text-2xl font-extrabold">
          {s.notebookTitle} · {catName}
        </h1>
      </header>

      <div className="flex min-h-0 flex-1 snap-y flex-col gap-6 overflow-y-auto px-4 pb-8">
        {pages.map((page) => (
          <section
            key={page.conceptId}
            data-testid="notebook-page"
            data-locked={page.locked}
            className="paper relative snap-start rounded-lg border-l-[14px] border-l-red-300 px-5 pt-3 pb-6 shadow-[3px_4px_0_0_rgb(0_0_0/0.15)]"
          >
            <h2 className="mb-1 text-sm font-bold tracking-wide text-stone-500 uppercase">
              {s.stepLabel(page.order)} · {page.locked ? s.lockedPage : page.name}
            </h2>
            {page.locked ? (
              <p className="hand py-4 text-center text-5xl text-stone-400">{s.lockedPage}</p>
            ) : (
              page.slots.map((slot) => (
                <div key={slot.id} className="mt-3" data-testid="notebook-slot" data-slot={slot.id}>
                  <h3 className="text-lg leading-snug font-bold text-stone-700">{slot.question}</h3>
                  {slot.notes.length === 0 ? (
                    <p className="hand text-[24px] text-stone-400">{slot.skipped ? s.skippedSlot : "…"}</p>
                  ) : (
                    <ul>
                      {slot.notes.map((note) => (
                        <li key={note.id}>
                          <button
                            type="button"
                            onClick={() => setOpen(open === note.id ? null : note.id)}
                            aria-expanded={open === note.id}
                            className={`hand w-full text-left text-[28px] leading-tight ${note.active ? "" : "line-through opacity-50"}`}
                          >
                            {note.text}
                          </button>
                          {open === note.id && (
                            <p className="pop-in mb-2 rounded-xl bg-white px-4 py-3 text-lg leading-snug font-medium shadow" data-testid="your-words">
                              {s.yourWords(note.sourceText)}
                            </p>
                          )}
                        </li>
                      ))}
                      {slot.skipped && <li className="hand text-[24px] text-stone-400">{s.skippedSlot}</li>}
                    </ul>
                  )}
                </div>
              ))
            )}
          </section>
        ))}
      </div>
    </main>
  );
}
