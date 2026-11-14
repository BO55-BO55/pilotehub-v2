"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Compass, House, User } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * Figma "Bottom navigation": Accueil · Explorer · Bibliothèque · Compte.
 * 72 px tall, thumb-reachable; active tab = tinted pill around the icon + bold label.
 * Client Component only because the active tab depends on the current path.
 */
type Tab = { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean };

export function BottomNav({ labels }: { labels: { home: string; explore: string; library: string; account: string; mainLabel: string } }) {
  const pathname = usePathname() ?? "/";
  const tabs: Tab[] = [
    { href: "/", label: labels.home, icon: House, match: (p) => p === "/" },
    {
      href: "/explorer",
      label: labels.explore,
      icon: Compass,
      match: (p) => p.startsWith("/explorer") || p.startsWith("/documents") || p.startsWith("/search") || p.startsWith("/professors"),
    },
    { href: "/library", label: labels.library, icon: Bookmark, match: (p) => p.startsWith("/library") },
    { href: "/account", label: labels.account, icon: User, match: (p) => p.startsWith("/account") || p.startsWith("/sign-") },
  ];

  return (
    <nav
      aria-label={labels.mainLabel}
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white"
    >
      <ul className="mx-auto grid h-bottomnav w-full max-w-(--breakpoint-sm) grid-cols-4">
        {tabs.map((tab) => {
          const active = tab.match(pathname);
          return (
            <li key={tab.href} className="flex">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-1 flex-col items-center justify-center gap-1 text-caption",
                  active ? "font-bold text-blue-700" : "text-ink-600",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-14 items-center justify-center rounded-pill transition-colors",
                    active && "bg-sky-100",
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
