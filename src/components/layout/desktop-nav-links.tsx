"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { sectionOf, type NavSection } from "./nav-sections";

type Props = { label: string; links: Array<{ section: NavSection; href: string; label: string }> };

function NavLinks({ label, links, current }: Props & { current: NavSection | null }) {
  return (
    <nav aria-label={label}>
      <ul className="flex items-center gap-1">
        {links.map((link) => {
          const active = current === link.section;
          return (
            <li key={link.section}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-10 items-center rounded-pill px-4 text-label transition-colors",
                  active ? "bg-sky-100 text-blue-700" : "text-ink-600 hover:bg-sky-50 hover:text-ink-900",
                )}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Section links of the desktop header; the current section gets the tinted pill of the bottom nav. */
export function DesktopNavLinks(props: Props) {
  const pathname = usePathname();
  return <NavLinks {...props} current={pathname ? sectionOf(pathname) : null} />;
}

/** Same links without a current section: the Suspense fallback in prerendered shells. */
export function DesktopNavLinksFallback(props: Props) {
  return <NavLinks {...props} current={null} />;
}
