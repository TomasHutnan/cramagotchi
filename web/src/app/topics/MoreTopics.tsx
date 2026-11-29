"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { t } from "@/lib/i18n";

/** "+ PRIDAJ": a static sheet of greyed topics marked "Čoskoro". It adds nothing (no upload). */
export function MoreTopics() {
  const s = t();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="dashed" block onClick={() => setOpen(true)}>
        {s.addTopic}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={s.moreTopics} labelledBy="more-topics" testId="more-topics">
        <ul className="flex flex-col gap-3">
          {s.moreTopicList.map((name) => (
            <li key={name} className="flex items-center justify-between rounded-[20px] border-2 border-locked-circle bg-white/60 px-5 py-4 opacity-60" aria-disabled>
              <span className="text-xl font-extrabold text-text-muted">{name}</span>
              <span className="rounded-full bg-locked-circle px-3 py-1 text-sm font-black text-text-muted uppercase">{s.comingSoon}</span>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
