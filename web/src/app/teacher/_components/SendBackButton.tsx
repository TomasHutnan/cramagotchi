"use client";

import { sendBackAction } from "../sendBackActions";

/** "Pošli späť na opravu (n)" with a confirm dialog, then "Poslané späť: n · opravené: m". */
export function SendBackButton({ misconceptionId, pending, sent, fixed }: { misconceptionId: string; pending: number; sent: number; fixed: number }) {
  return (
    <form
      action={sendBackAction}
      onSubmit={(e) => {
        if (!confirm(`Poslať späť na opravu ${pending} žiakom? Ich mačka prečiarkne zlé poznámky a opýta sa znova.`)) e.preventDefault();
      }}
      className="flex items-center gap-3"
      onClick={(e) => e.stopPropagation()}
    >
      <input type="hidden" name="misconceptionId" value={misconceptionId} />
      {pending > 0 && (
        <button className="rounded-full bg-wrong px-4 py-1.5 text-sm font-extrabold text-white" data-testid="send-back">
          Pošli späť na opravu ({pending})
        </button>
      )}
      {sent > 0 && (
        <span className="tnum text-sm font-extrabold text-text-muted" data-testid="sent-back">
          Poslané späť: {sent} · opravené: {fixed}
        </span>
      )}
    </form>
  );
}
