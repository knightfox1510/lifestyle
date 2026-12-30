"use client";

import { useRouter } from "next/navigation";

import { cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { DAY_RANGE_COOKIE, type DayRangeMode } from "@/modules/day-range";
import { useSafeTransition } from "@/lib/use-safe";

const save = (m: DayRangeMode) => {
  document.cookie = `${DAY_RANGE_COOKIE}=${m}; path=/; max-age=31536000; samesite=lax`;
};

/** Day (8 to 20, widened to fit) or 24h for Today's timeline; kept on this device for a year. */
export function DayRangeToggle({ mode }: { mode: DayRangeMode }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  const pick = (m: DayRangeMode) => {
    save(m);
    start(() => router.refresh());
  };
  return (
    <span role="group" aria-label={t("Timeline range")} className="flex rounded-full bg-arc-track p-0.5">
      {(["day", "full"] as const).map((m) => (
        <button
          key={m}
          type="button"
          disabled={pending}
          aria-pressed={mode === m}
          onClick={() => pick(m)}
          className={cx("min-h-7 rounded-full px-2.5 text-[11px] font-semibold", mode === m ? "bg-surface text-fg shadow-sm" : "text-fg-muted")}
        >
          {m === "day" ? t("Day") : t("24h")}
        </button>
      ))}
    </span>
  );
}
