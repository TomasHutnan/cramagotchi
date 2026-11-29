"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { t } from "@/lib/i18n";

/** "ŠTART" calls `POST /api/cats/:id/exam` (TASK7) and opens the graded paper. Locked: a disabled-looking button to the path. */
export function ExamStart({ catId, topicId, unlocked, retry = false }: { catId: string; topicId: string; unlocked: boolean; retry?: boolean }) {
  const s = t();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!unlocked) {
    return (
      <Button href={`/path/${topicId}`} block disabledLook className="text-xl" data-testid="exam-locked">
        {s.examLocked}
      </Button>
    );
  }

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/cats/${catId}/topics/${topicId}/exam`, { method: "POST" }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { checkId?: string } | null;
    if (res?.ok && body?.checkId) {
      router.push(`/check/${body.checkId}`);
      return;
    }
    setBusy(false);
    setError(res?.status === 404 ? s.examNotReady : s.networkError);
  }

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <p className="pop-in rounded-[20px] bg-sheet px-4 py-3 text-center text-lg font-extrabold text-outline" role="alert">
          {error}
        </p>
      )}
      <Button block onClick={() => void start()} disabled={busy} data-testid="exam-start">
        {busy ? "…" : retry ? s.examRetry : s.examStart}
      </Button>
    </div>
  );
}
