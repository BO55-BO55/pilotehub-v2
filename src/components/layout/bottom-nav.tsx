"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, House } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import { sectionOf, type NavSection } from "./nav-sections";

/**
 * Figma "Bottom navigation" (phones and tablets; the desktop header replaces it from lg).
 * 72 px, PH/Shadow nav, active tab = sky pill around a blue icon + blue/700 label.
 *
 * The design's Bibliothèque and Compte tabs need accounts and are not part of this
 * version; add them to `tabs` when sign-in ships.
 */
export type BottomNavProps = {
  mainLabel: string;
  tabs: Array<{ section: NavSection; href: string; label: string }>;
};

const ICONS: Partial<Record<NavSection, LucideIcon>> = { home: House, explore: Compass };

function NavBar({ mainLabel, tabs, current }: BottomNavProps & { current: NavSection | null }) {
  return (
    <nav
      aria-label={mainLabel}
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 bg-white shadow-nav lg:hidden"
    >
      <ul className="mx-auto flex h-bottomnav w-full max-w-2xl p-2">
        {tabs.map((tab) => {
          const active = current === tab.section;
          const glyph = ICONS[tab.section] ?? House;
          return (
            <li key={tab.section} className="flex flex-1">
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
                  <Icon icon={glyph} />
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
export function BottomNav(props: BottomNavProps) {
  const pathname = usePathname();
  return <NavBar {...props} current={pathname ? sectionOf(pathname) : null} />;
}

/** Same bar without an active tab: the Suspense fallback in prerendered shells. */
export function BottomNavFallback(props: BottomNavProps) {
  return <NavBar {...props} current={null} />;
}
