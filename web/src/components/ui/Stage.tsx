import type { ReactNode } from "react";

/** The orange stage: `/bg/home.png` as cover, the token gradient as the fallback. */
export function Stage({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <div className={`stage-bg relative ${className}`}>{children}</div>;
}
