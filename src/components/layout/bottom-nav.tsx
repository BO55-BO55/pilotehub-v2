"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, House } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * Figma "Bottom navigation" (phones and tablets; the desktop header replaces it from lg).
 * 72 px, PH/Shadow nav, active tab = sky pill around a blue icon + blue/700 label.
 *
 * The design's Bibliothèque and Compte tabs need accounts and are not part of this
 * version; add them to `tabsFor` when sign-in ships.
 */
type Labels = { home: string; explore: string; mainLabel: string };
type Tab = { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean };

function tabsFor(labels: Labels): Tab[] {
  return [
    { href: "/", label: labels.home, icon: House, match: (p) => p === "/" },
    {
      href: "/explorer",
      label: labels.explore,
      icon: Compass,
      match: (p) => p.startsWith("/explorer") || p.startsWith("/documents") || p.startsWith("/search"),
    },
  ];
}

function NavBar({ labels, pathname }: { labels: Labels; pathname: string | null }) {
  return (
    <nav
      aria-label={labels.mainLabel}
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 bg-white shadow-nav lg:hidden"
    >
      <ul className="mx-auto flex h-bottomnav w-full max-w-2xl p-2">
        {tabsFor(labels).map((tab) => {
          const active = pathname !== null && tab.match(pathname);
          return (
            <li key={tab.href} className="flex flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-1 flex-col items-center gap-1 rounded-control text-caption",
                  active ? "text-blue-700" : "text-ink-400 hover:text-ink-600",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-16 items-center justify-center rounded-pill transition-colors",
                    active ? "bg-sky-100 text-blue-600" : "",
                  )}
                >
                  <Icon icon={tab.icon} />
                </span>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Reads the current path to highlight the active tab. Render inside <Suspense>. */
export function BottomNav({ labels }: { labels: Labels }) {
  return <NavBar labels={labels} pathname={usePathname()} />;
}

/** Same bar without an active tab: the Suspense fallback in prerendered shells. */
export function BottomNavFallback({ labels }: { labels: Labels }) {
  return <NavBar labels={labels} pathname={null} />;
}
