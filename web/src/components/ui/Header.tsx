import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon, FlameIcon, NotebookIcon, TrophyIcon } from "@/components/icons";
import { t } from "@/lib/i18n";

/**
 * Top bar (`header` color, 88 px): an optional back arrow, then the avatar, the name and the progress bar
 * (or any `title`), and a right slot for the streak, the notebook icon and later the trophy.
 */
export function Header({
  backHref,
  catName,
  progress,
  title,
  right,
  sticky = false,
}: {
  backHref?: string;
  catName?: string;
  /** 0..1 */
  progress?: number;
  title?: ReactNode;
  right?: ReactNode;
  sticky?: boolean;
}) {
  const s = t();
  return (
    <header
      className={`z-20 flex h-[88px] shrink-0 items-center gap-3 bg-header px-4 shadow-[0_2px_0_rgb(0_0_0/0.06)] ${sticky ? "sticky top-0" : ""}`}
      data-testid="header"
    >
      {backHref && (
        <Link href={backHref} aria-label={s.back} className="-ml-1 flex size-11 shrink-0 items-center justify-center rounded-full text-name active:bg-black/10">
          <BackIcon className="size-8" />
        </Link>
      )}
      {catName !== undefined && <Avatar />}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        {catName !== undefined && (
          <span className="truncate text-xl leading-none font-black text-name uppercase" data-testid="cat-name">
            {catName}
          </span>
        )}
        {title !== undefined && <span className="truncate text-2xl leading-none font-black text-name uppercase">{title}</span>}
        {progress !== undefined && <ProgressBar value={progress} />}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </header>
  );
}

/** `idle.png` cropped to the head in a 56 px circle with a 3 px ring. */
export function Avatar({ size = 56 }: { size?: number }) {
  return (
    <span
      className="relative shrink-0 overflow-hidden rounded-full border-[3px] border-avatar-ring bg-stage-horizon"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Image src="/cat/idle.png" alt="" width={351} height={428} className="absolute max-w-none" style={{ width: size * 1.7, left: -size * 0.35, top: -size * 0.1 }} />
    </span>
  );
}

export function ProgressBar({ value }: { value: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <span className="block h-3 w-full overflow-hidden rounded-full bg-bar-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <span className="block h-full rounded-full bg-bar-fill transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </span>
  );
}

/** Flame and number; hidden at 0. */
export function StreakBadge({ streak }: { streak: number }) {
  const s = t();
  if (streak <= 0) return null;
  return (
    <span className="flex items-center gap-0.5 text-2xl font-black text-name" aria-label={`${s.streak}: ${streak}`} data-testid="streak">
      <FlameIcon className="size-8" />
      {streak}
    </span>
  );
}

/** The right slot of Home, Topics and Path. One place, so a new icon (the trophy, TASK8) shows up on all three. */
export function HeaderActions({ streak }: { streak: number }) {
  return (
    <>
      <StreakBadge streak={streak} />
      <TrophyButton />
      <NotebookButton />
    </>
  );
}

export function TrophyButton() {
  const s = t();
  return (
    <Link href="/leaderboard" aria-label={s.leaderboard} data-testid="leaderboard-link" className="flex size-12 items-center justify-center rounded-full text-name active:bg-black/10">
      <TrophyIcon className="size-8" />
    </Link>
  );
}

export function NotebookButton() {
  const s = t();
  return (
    <Link href="/notebook" aria-label={s.notebook} data-testid="notebook-link" className="flex size-12 items-center justify-center rounded-full text-name active:bg-black/10">
      <NotebookIcon className="size-8" />
    </Link>
  );
}
