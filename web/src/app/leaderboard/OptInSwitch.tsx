"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { t } from "@/lib/i18n";

/** "Zobraziť ma v rebríčku": off by default; saves on tap and refreshes the list. */
export function OptInSwitch({ catId, optIn }: { catId: string; optIn: boolean }) {
  const s = t();
  const router = useRouter();
  const [on, setOn] = useState(optIn);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const next = !on;
    setOn(next);
    setBusy(true);
    const res = await fetch(`/api/cats/${catId}/leaderboard`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ optIn: next }),
    }).catch(() => null);
    if (!res?.ok) setOn(!next);
    setBusy(false);
    router.refresh();
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={toggle}
      data-testid="leaderboard-optin"
      className="flex w-full items-center justify-between gap-4 rounded-[20px] border-[3px] border-bar-track bg-white px-5 py-4 text-left text-lg font-extrabold text-name"
    >
      {s.boardShowMe}
      <span className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-primary-side" : "bg-locked-circle"}`}>
        <span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-[left] ${on ? "left-7" : "left-1"}`} />
      </span>
    </button>
  );
}
