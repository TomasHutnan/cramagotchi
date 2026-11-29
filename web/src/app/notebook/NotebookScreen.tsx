"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BackIcon } from "@/components/icons";
import { t } from "@/lib/i18n";
import type { NotebookPage } from "@/server/notebookView";

/** The cat's school notebook: one page per step, step-number tabs at the top, paper style. */
export function NotebookScreen({ catName, pages, initialPage }: { catName: string; pages: NotebookPage[]; initialPage?: string }) {
  const s = t();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const firstOpen = pages.find((p) => p.conceptId === initialPage) ?? [...pages].reverse().find((p) => !p.locked) ?? pages[0];
  const [pageId, setPageId] = useState(firstOpen?.conceptId);
  const page = pages.find((p) => p.conceptId === pageId) ?? pages[0];

  // Back to the screen that opened the notebook (Home, Topics, Path), or Home when there is none.
  function back() {
    if (window.history.length > 1) router.back();
    else router.push("/home");
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col bg-sheet">
      <header className="flex shrink-0 items-center gap-2 bg-header px-3 py-3 shadow-[0_2px_0_rgb(0_0_0/0.06)]">
        <button type="button" onClick={back} aria-label={s.back} className="flex size-11 items-center justify-center rounded-full text-name active:bg-black/10">
          <BackIcon className="size-8" />
        </button>
        <h1 className="truncate text-2xl font-black text-name">
          {s.notebookTitle} · {catName}
        </h1>
      </header>

      <nav className="flex shrink-0 gap-2 overflow-x-auto px-4 pt-4" role="tablist" aria-label={s.notebookTitle}>
        {pages.map((p) => {
          const selected = p.conceptId === page?.conceptId;
          return (
            <button
              key={p.conceptId}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setPageId(p.conceptId);
                setOpen(null);
              }}
              data-testid="notebook-tab"
              className={`flex h-12 min-w-12 shrink-0 items-center justify-center rounded-t-[16px] px-3 text-xl font-black ${
                selected ? "bg-paper text-ink shadow-[0_-3px_0_var(--card-head)_inset]" : p.locked ? "bg-locked-circle text-text-muted" : "bg-card-body text-card-title"
              }`}
            >
              {p.order}
            </button>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8">
        {page && (
          <section
            key={page.conceptId}
            data-testid="notebook-page"
            data-locked={page.locked}
            className="paper relative min-h-full rounded-b-[20px] rounded-tr-[20px] border-l-[14px] border-l-red-300 px-5 pt-3 pb-6 shadow-[0_6px_18px_rgb(0_0_0/0.15)]"
          >
            <h2 className="mb-1 text-sm font-extrabold tracking-wide text-text-muted uppercase">
              {s.stepLabel(page.order)} · {page.locked ? s.lockedPage : page.name}
            </h2>
            {page.locked ? (
              <p className="hand py-4 text-center text-5xl text-stone-400">{s.lockedPage}</p>
            ) : (
              page.slots.map((slot) => (
                <div key={slot.id} className="mt-3" data-testid="notebook-slot" data-slot={slot.id} data-freshness={slot.freshness ?? undefined}>
                  <h3 className="text-lg leading-snug font-extrabold text-text">
                    {slot.question}
                    {slot.freshness === "forgotten" && (
                      <span className="ml-2 rounded-full bg-locked-circle px-2 py-0.5 align-middle text-xs font-extrabold text-text-muted" data-testid="forgotten">
                        {s.forgottenLabel}
                      </span>
                    )}
                  </h3>
                  {slot.notes.length === 0 ? (
                    <p className="hand text-[24px] text-stone-400">{slot.skipped ? s.skippedSlot : "…"}</p>
                  ) : (
                    <ul style={{ opacity: slot.freshness === "forgotten" ? 0.25 : slot.freshness === "fading" ? 0.55 : 1 }}>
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
                            <p className="pop-in mb-2 rounded-[20px] border-2 border-outline bg-white px-4 py-3 text-lg leading-snug font-bold text-outline" data-testid="your-words">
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
        )}
      </div>
    </main>
  );
}
