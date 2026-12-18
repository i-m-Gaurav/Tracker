"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenCheck, Brain, Sun } from "lucide-react";

const LINKS = [
  { href: "/", label: "Today", icon: Sun },
  { href: "/syllabus", label: "Syllabus", icon: BookOpenCheck },
  { href: "/quiz", label: "Quiz", icon: Brain },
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
    <>
      <header className="flex items-center gap-2.5 px-4 pt-5 sm:px-8 lg:fixed lg:inset-y-0 lg:left-0 lg:w-[224px] lg:flex-col lg:items-stretch lg:gap-8 lg:border-r lg:border-line lg:bg-surface lg:px-5 lg:pt-9">
        <Link href="/" className="flex items-center gap-2.5 lg:px-2">
          <Mark />
          <span className="font-display text-[19px] font-semibold tracking-tight">AI full stack</span>
        </Link>
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="space-y-1">
            {LINKS.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={isActive(href) ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors ${
                    isActive(href) ? "bg-iris-soft text-iris-deep" : "text-muted hover:bg-paper hover:text-ink"
                  }`}
                >
                  <Icon className="size-[18px]" strokeWidth={2} />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <ul className="mx-auto flex max-w-md">
          {LINKS.map(({ href, label, icon: Icon }) => (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={isActive(href) ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium ${isActive(href) ? "text-iris" : "text-muted"}`}
              >
                <Icon className="size-5" strokeWidth={2} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
