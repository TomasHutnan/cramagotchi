import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar, Header } from "@/components/ui/Header";
import { t } from "@/lib/i18n";
import { getDb } from "@/server/db";
import type { BoardRow } from "@/server/game/leaderboard";
import { getLeaderboardView, type BoardTab } from "@/server/leaderboardView";
import { getCurrentCat } from "@/server/session";
import { OptInSwitch } from "./OptInSwitch";

export const dynamic = "force-dynamic";

/** Class leaderboard (docs/GAME.md section 8): steps passed this week or the streak. Never exam scores or student labels. */
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const s = t();
  const tab: BoardTab = (await searchParams).tab === "streak" ? "streak" : "week";
  const view = getLeaderboardView(getDb(), cat.id, tab);
  const value = tab === "week" ? s.boardWeekValue : s.boardStreakValue;

  return (
    <main className="flex min-h-0 flex-1 flex-col bg-sheet">
      <Header backHref="/home" title={s.leaderboard} />
      {!view.inClass || !view.board ? (
        <p className="p-8 text-center text-xl font-extrabold text-name" data-testid="not-in-class">
          {s.notInClass}
        </p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-5">
          <h1 className="text-center text-2xl font-black text-outline">{s.leaderboardTitle(view.className)}</h1>

          <div className="grid grid-cols-3 gap-1 rounded-[18px] bg-locked-circle/60 p-1" role="tablist">
            <TabLink href="/leaderboard?tab=week" active={tab === "week"} label={s.boardTabWeek} />
            <TabLink href="/leaderboard?tab=streak" active={tab === "streak"} label={s.boardTabStreak} />
            <span role="tab" aria-disabled className="flex flex-col items-center justify-center rounded-[14px] py-1.5 text-base font-extrabold text-text-muted">
              {s.boardTabSchool}
              <span className="text-[11px] leading-none">{s.boardSoon}</span>
            </span>
          </div>

          {!view.board.optedIn && (
            <div className="rounded-[20px] border-2 border-dashed border-bar-track bg-white px-5 py-3 text-center" data-testid="my-place">
              <span className="text-xl font-black text-name">{s.boardMyPlace(view.board.myRank)}</span>{" "}
              <span className="text-base text-text-muted">{s.boardOnlyYou}</span>
            </div>
          )}

          <ol className="flex flex-col gap-2" data-testid="board">
            {view.board.top.length === 0 && <li className="text-center text-text-muted">{s.boardEmpty}</li>}
            {view.board.top.map((r) => (
              <Row key={r.catId} r={r} value={value(r.value)} you={s.boardYou} />
            ))}
          </ol>
          {view.board.pinned && (
            <ol className="sticky bottom-0 -mx-1 border-t-2 border-dashed border-bar-track bg-sheet px-1 pt-2" data-testid="pinned">
              <Row r={view.board.pinned} value={value(view.board.pinned.value)} you={s.boardYou} />
            </ol>
          )}

          <div className="mt-auto pt-2">
            <OptInSwitch catId={cat.id} optIn={view.board.optedIn} />
          </div>
        </div>
      )}
    </main>
  );
}

function TabLink({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      role="tab"
      aria-selected={active}
      replace
      className={`flex items-center justify-center rounded-[14px] py-2.5 text-base font-black ${active ? "bg-white text-outline shadow" : "text-name"}`}
    >
      {label}
    </Link>
  );
}

function Row({ r, value, you }: { r: BoardRow; value: string; you: string }) {
  return (
    <li
      className={`flex list-none items-center gap-3 rounded-[18px] px-4 py-2.5 ${r.isMe ? "bg-primary ring-[3px] ring-primary-side" : "bg-white"}`}
      data-me={r.isMe || undefined}
    >
      <span className={`w-8 text-center text-xl font-black tabular-nums ${r.rank <= 3 ? "text-card-title" : "text-text-muted"}`}>{r.rank}.</span>
      <Avatar size={44} />
      <span className="min-w-0 flex-1 truncate text-lg font-black text-outline">
        {r.name}
        {r.isMe && <span className="ml-2 text-sm font-extrabold text-primary-text">({you})</span>}
      </span>
      <span className="text-lg font-extrabold whitespace-nowrap text-name tabular-nums">{value}</span>
    </li>
  );
}
