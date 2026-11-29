"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Cat } from "@/components/Cat";
import { Button } from "@/components/ui/Button";
import { Stage } from "@/components/ui/Stage";
import { t } from "@/lib/i18n";

export function CheckRunner({ catId, catName, conceptId }: { catId: string; catName: string; conceptId: string }) {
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
    <Stage className="flex flex-1 flex-col items-center justify-center gap-8 px-8">
      <Cat expression={failed ? "sad" : "thinking"} size={240} preload />
      <p className="rounded-[20px] border-2 border-outline bg-white px-5 py-3 text-center text-2xl font-black text-outline" data-testid="check-status">
        {failed ? s.checkError : s.checkRunning(catName)}
      </p>
      {failed && (
        <div className="flex gap-3">
          <Button size="md" onClick={() => void run()}>
            {s.tryAgain}
          </Button>
          <Button size="md" variant="secondary" href={`/step/${conceptId}`}>
            {s.back}
          </Button>
        </div>
      )}
    </Stage>
  );
}
