"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ScreenHero } from "@/components/blocks";
import { useT } from "@/lib/i18n/client";

/** The Plan area's screen tops, one per tab, as in the mockup. A goal's own page has its own title. */
export function PlanHero({ fallback = null }: { fallback?: ReactNode }) {
  const path = usePathname();
  const t = useT();
  if (path === "/plan") return <ScreenHero scene="peaks" height={170} title={<>{t("The year,")}<br />{t("in lanes")}</>} />;
  if (path === "/plan/tasks") return <ScreenHero title={t("Get it done")} subtitle={t("Today's plan, what's next, and what repeats.")} />;
  if (path === "/plan/focus") return <ScreenHero title={t("Work")} subtitle={t("Meetings, focus and the goals they serve.")} />;
  if (path === "/plan/recap") return <ScreenHero scene="peaks" title={t("Your year")} />;
  return <>{fallback}</>;
}
