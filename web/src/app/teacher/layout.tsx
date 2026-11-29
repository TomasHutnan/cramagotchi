import type { Metadata } from "next";
import Image from "next/image";
import { teacherSk as s } from "@/lib/i18n/teacher";
import { getDemoTopic, localize } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { teacherClassId } from "@/server/teacher/current";
import { getClassInfo } from "@/server/teacher/classData";
import { AutoRefresh } from "./AutoRefresh";
import { Nav } from "./Nav";
import "./teacher.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: s.appTitle };

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const classId = await teacherClassId();
  const info = getClassInfo(getDb(), classId) ?? getClassInfo(getDb());
  const classes = getDb().prepare("SELECT id, name FROM classes ORDER BY name").all() as { id: string; name: string }[];
  return (
    <div className="teacher-app flex min-h-dvh min-w-[1280px] bg-sheet text-outline">
      <aside className="sticky top-0 flex h-dvh w-[240px] shrink-0 flex-col gap-6 border-r border-[#F0E2C4] bg-white px-4 py-6">
        <div className="flex flex-col items-start gap-2 px-2">
          <Image src="/icon.png" alt="" width={44} height={44} className="rounded-xl" />
          <Image src="/wordmark.png" alt="Cramagotchi" width={180} height={58} data-testid="wordmark" />
        </div>
        {info && (
          <div className="flex flex-col gap-1.5 rounded-2xl bg-sheet px-4 py-3">
            <span className="text-lg font-black">
              {info.name} · {info.subject}
            </span>
            {info.simulated && (
              <span className="w-fit rounded-full bg-locked-circle px-2 py-0.5 text-xs font-extrabold text-name">{s.simulatedBadge}</span>
            )}
          </div>
        )}
        {classes.length > 1 && (
          <div className="flex gap-1 px-2" data-testid="class-switcher">
            {classes.map((c) => (
              <a
                key={c.id}
                href={`/teacher/class/${c.id}`}
                className={`rounded-full px-3 py-1 text-sm font-extrabold ${c.id === info?.id ? "bg-primary text-primary-text" : "bg-sheet hover:bg-card-head"}`}
              >
                {c.name}
              </a>
            ))}
          </div>
        )}
        <Nav />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-[#F0E2C4] bg-sheet/95 px-8 backdrop-blur">
          <span className="text-xl font-black">{localize(getDemoTopic().title)}</span>
          <span className="flex items-center gap-2 text-sm font-extrabold text-primary-text">
            <span className="size-2.5 animate-pulse rounded-full bg-primary-side" /> {s.live}
          </span>
        </header>
        <main className="flex-1 px-8 py-6">{info ? children : <p className="text-lg">{s.noClass}</p>}</main>
      </div>
      <AutoRefresh />
    </div>
  );
}
