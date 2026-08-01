"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import { cn } from "@/lib/cn";

const NAV: { href: Route; label: string }[] = [
  { href: "/projects", label: "Projects" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/case-study", label: "Case study" },
];

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[86rem] items-center gap-4 px-4 sm:gap-6 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 font-semibold tracking-tight text-ink"
        >
          <Logo />
          <span>
            Harmonize<span className="text-accent">Rx</span>
          </span>
        </Link>

        {/* Scrolls rather than wraps, so the bar keeps its height on narrow screens. */}
        <nav aria-label="Main" className="ml-auto min-w-0 overflow-x-auto">
          <ul className="flex items-center gap-1">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "block rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors sm:px-3",
                      active ? "bg-accent-soft font-medium text-accent-strong" : "text-ink-2 hover:bg-card-sunken hover:text-ink",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" className="shrink-0">
      <rect x="1.5" y="3" width="7" height="4" rx="1" fill="var(--color-ink)" />
      <rect x="1.5" y="13" width="7" height="4" rx="1" fill="var(--color-ink)" />
      <rect x="11.5" y="8" width="7" height="4" rx="1" fill="var(--color-accent)" />
      <path
        d="M8.5 5h1.5a2 2 0 0 1 2 2v1M8.5 15h1.5a2 2 0 0 0 2-2v-1"
        stroke="var(--color-accent)"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}
