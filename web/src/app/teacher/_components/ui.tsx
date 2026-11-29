import Link from "next/link";
import type { ReactNode } from "react";
import { teacherSk as s } from "@/lib/i18n/teacher";
import { calendarDaysBetween } from "@/server/game/stats";

export function Card({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`teacher-card p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-baseline justify-between gap-4">
          {title && <h2 className="text-lg font-black">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-3xl font-black">{children}</h1>
      {sub && <p className="mt-1 text-sm text-text-muted">{sub}</p>}
    </div>
  );
}

export function LiveBadge() {
  return <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 align-middle text-[11px] font-extrabold text-primary-text">{s.liveBadge}</span>;
}

/** "Žiak 7 · Luna", with the live badge for students working in the app right now. */
export function StudentName({ display, live, href }: { display: string; live: boolean; href?: string }) {
  const name = <span className="font-extrabold">{display}</span>;
  return (
    <span className="whitespace-nowrap">
      {href ? (
        <Link href={href} className="hover:underline">
          {name}
        </Link>
      ) : (
        name
      )}
      {live && <LiveBadge />}
    </span>
  );
}

/** Fixed (green) and open (red) share of the affected students. */
export function FixedOpenBar({ fixed, open, width = 120 }: { fixed: number; open: number; width?: number }) {
  const total = Math.max(1, fixed + open);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="flex h-2.5 overflow-hidden rounded-full bg-locked-circle" style={{ width }}>
        <span className="bg-primary-side" style={{ width: `${(fixed / total) * 100}%` }} />
        <span className="bg-wrong" style={{ width: `${(open / total) * 100}%` }} />
      </span>
      <span className="tnum text-xs whitespace-nowrap text-text">
        <span className="text-primary-text">{s.fixedCount(fixed)}</span> · <span className="text-wrong">{s.openCount(open)}</span>
      </span>
    </span>
  );
}

export function Chip({ fixed }: { fixed: boolean }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-extrabold ${fixed ? "bg-primary text-primary-text" : "bg-wrong-bg text-wrong ring-1 ring-wrong"}`}
    >
      {fixed ? s.fixed : s.open}
    </span>
  );
}

export function Quote({ children }: { children: ReactNode }) {
  return <span className="text-text">„{children}“</span>;
}

/** A thin horizontal bar for a 0..1 share. */
export function ShareBar({ value, width = 96, color = "bg-primary-side" }: { value: number; width?: number; color?: string }) {
  return (
    <span className="inline-flex h-2 overflow-hidden rounded-full bg-locked-circle align-middle" style={{ width }}>
      <span className={color} style={{ width: `${Math.round(value * 100)}%` }} />
    </span>
  );
}

export function pct(x: number): string {
  return `${Math.round(x * 100)} %`;
}

export function num(x: number, digits = 1): string {
  return x.toLocaleString("sk-SK", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function shortDate(iso: string | null): string {
  if (!iso) return "–";
  const d = new Date(iso);
  return `${d.getDate()}. ${d.getMonth() + 1}.`;
}

export function daysAgo(iso: string | null, now = Date.now()): string {
  if (!iso) return "nikdy";
  const days = calendarDaysBetween(iso, new Date(now).toISOString());
  if (days <= 0) return "dnes";
  if (days === 1) return "včera";
  return `pred ${days} dňami`;
}
