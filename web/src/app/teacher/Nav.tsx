"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { teacherSk as s } from "@/lib/i18n/teacher";

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {s.nav.map((item) => {
        const active = item.href === "/teacher" ? path === "/teacher" : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`rounded-xl px-4 py-2.5 text-[15px] font-extrabold ${active ? "bg-card-head text-outline" : "text-name hover:bg-sheet"}`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
