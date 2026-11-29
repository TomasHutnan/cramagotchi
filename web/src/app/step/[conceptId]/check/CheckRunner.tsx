"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Cat } from "@/components/Cat";
import { t } from "@/lib/i18n";

export function CheckRunner({ catId, conceptId }: { catId: string; conceptId: string }) {
  const s = t();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  async function run() {
    setFailed(false);
    const res = await fetch(`/api/cats/${catId}/steps/${conceptId}/check`, { method: "POST" }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { ok?: boolean; checkId?: string } | null;
    if (body?.ok && body.checkId) router.replace(`/check/${body.checkId}`);
    else setFailed(true);
  }

  useEffect(() => {
    // Strict mode mounts twice in dev; one check per visit.
    if (started.current) return;
    started.current = true;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-8">
      <Cat expression={failed ? "sad" : "thinking"} size={220} />
      <p className="text-center text-2xl font-bold" data-testid="check-status">
        {failed ? s.checkError : s.checkRunning}
      </p>
      {failed && (
        <div className="flex gap-3">
          <button type="button" onClick={() => void run()} className="rounded-2xl border-4 border-foreground bg-accent px-6 py-3 text-xl font-extrabold text-white">
            {s.tryAgain}
          </button>
          <Link href={`/step/${conceptId}`} className="rounded-2xl border-4 border-foreground bg-white px-6 py-3 text-xl font-extrabold">
            {s.back}
          </Link>
        </div>
      )}
    </main>
  );
}
