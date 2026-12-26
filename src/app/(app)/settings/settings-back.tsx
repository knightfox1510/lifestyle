"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { useT } from "@/lib/i18n/client";

export function SettingsBack() {
  const path = usePathname();
  const t = useT();
  if (path === "/settings") return null;
  return (
    <Link href="/settings" className="-ml-1 mb-1 inline-flex items-center gap-0.5 text-[13px] font-medium text-fg-muted hover:text-fg">
      <ChevronLeft className="size-4" aria-hidden /> {t("Settings")}
    </Link>
  );
}
