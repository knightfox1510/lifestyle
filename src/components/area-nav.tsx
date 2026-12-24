"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";
import { activeAreaHref } from "@/modules/areas";

/** Shortcut row to related features (shown above a feature's title). */
export function AreaNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  const active = activeAreaHref(path, items);
  return (
    <nav aria-label="Related" className="print:hidden -mx-4 mb-3 flex gap-4 overflow-x-auto border-b border-border px-4 [scrollbar-width:none] md:mx-0 md:px-0">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={active === i.href ? "page" : undefined}
          className={cx(
            // Underlined text, so it reads as "where am I in this area", not as a second row of tabs.
            "-mb-px whitespace-nowrap border-b-2 py-2 text-[14px] font-medium",
            active === i.href ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
