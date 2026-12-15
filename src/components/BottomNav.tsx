"use client";
// Die Leiste unten mit den 5 Bereichen der App.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t } from "@/messages/en";

const icons = {
  today: <path d="M4 7.5h16M4 12h10M4 16.5h7M17.5 15.5l1.8 1.8 3.2-3.6" />,
  goals: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="0.6" />
    </>
  ),
  board: (
    <>
      <rect x="3.5" y="4.5" width="17" height="12" rx="2" />
      <path d="M7.5 12.5c1.2-3.5 3-3.5 3.5-1.2s2 2 5.5-1.8M9.5 16.5L8 20M14.5 16.5L16 20" />
    </>
  ),
  review: <path d="M4 19.5h16M7 16V11M12 16V6.5M17 16v-7" />,
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
};

const items = [
  { href: "/today", label: t.nav.today, icon: icons.today },
  { href: "/goals", label: t.nav.goals, icon: icons.goals },
  { href: "/board", label: t.nav.board, icon: icons.board },
  { href: "/review", label: t.nav.review, icon: icons.review },
  { href: "/settings", label: t.nav.settings, icon: icons.settings },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <ul className="mx-auto flex max-w-md px-2">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium tracking-wide transition-colors ${
                  active ? "text-accent-ink" : "text-ink-faint hover:text-ink-soft"
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {item.icon}
                </svg>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
