"use client";

import { useEffect, type ReactNode } from "react";

/** Bottom sheet: `sheet` color, a handle, radius 28, dimmed backdrop; a tap on the backdrop closes it. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  labelledBy,
  testId,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  labelledBy?: string;
  testId?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end" data-testid={testId}>
      <button type="button" aria-label="Zavrieť" onClick={onClose} className="fade-in absolute inset-0 bg-black/45" />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="sheet-up relative flex max-h-[88%] flex-col rounded-t-[28px] bg-sheet px-6 pt-3 pb-8 shadow-[0_-8px_30px_rgb(0_0_0/0.2)]"
      >
        <span aria-hidden className="mx-auto mb-4 h-1.5 w-12 shrink-0 rounded-full bg-black/20" />
        {title && (
          <h2 id={labelledBy} className="mb-4 text-2xl font-black text-outline">
            {title}
          </h2>
        )}
        <div className="min-h-0 overflow-y-auto">{children}</div>
      </section>
    </div>
  );
}
