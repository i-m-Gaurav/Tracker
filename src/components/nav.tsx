"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Today" },
  { href: "/syllabus", label: "Syllabus" },
  { href: "/quiz", label: "Quiz" },
];

function Mark() {
  // Three weeks of an activity grid, filling up.
  const cells = ["heat-1", "heat-0", "heat-2", "heat-2", "heat-3", "heat-1", "heat-3", "heat-4", "heat-4"];
  return (
    <span aria-hidden className="grid grid-cols-3 gap-[2px]">
      {cells.map((c, i) => (
        <span key={i} className="size-[7px] rounded-[2px]" style={{ background: `var(--color-${c})` }} />
      ))}
    </span>
  );
}

export function Nav() {
  const pathname = usePathname();
  if (pathname === "/login") return null;
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-[1100px] items-center justify-between gap-3 px-4 sm:px-8 lg:px-10">
        <Link href="/" className="flex items-center gap-2.5">
          <Mark />
          <span className="font-display text-[17px] font-semibold tracking-tight max-[380px]:hidden">AI full stack</span>
        </Link>
        <nav aria-label="Main">
          <ul className="flex items-center gap-1">
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isActive(href) ? "page" : undefined}
                  className={`rounded-full px-3.5 py-1.5 text-[15px] font-medium transition-colors ${
                    isActive(href) ? "bg-ink text-paper" : "text-muted hover:text-ink"
                  }`}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
