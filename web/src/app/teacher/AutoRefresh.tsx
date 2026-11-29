"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Refreshes the server data every 10 s, so a check or exam on a phone appears without a reload. */
export function AutoRefresh({ ms = 10_000 }: { ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), ms);
    return () => clearInterval(id);
  }, [router, ms]);
  return null;
}
