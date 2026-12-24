"use client";

import { useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";

/**
 * Phones get the year as a readable list (each goal with its progress) and can switch to the lanes;
 * wider screens always show the lanes, where the bars have room for their names.
 */
export function RoadmapView({ list, lanes }: { list: ReactNode; lanes: ReactNode }) {
  const t = useT();
  const [asLanes, setAsLanes] = useState(false);
  return (
    <div>
      <div className="mb-2 flex justify-end sm:hidden">
        <div role="radiogroup" aria-label={t("Show the year as")} className="flex rounded-full bg-surface-2 p-0.5 text-[12px] font-medium">
          {([[false, t("List")], [true, t("Timeline")]] as const).map(([v, label]) => (
            <button key={label} type="button" role="radio" aria-checked={asLanes === v} onClick={() => setAsLanes(v)} className={cx("rounded-full px-3 py-1", asLanes === v ? "bg-fg text-bg" : "text-fg-muted")}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={cx(asLanes ? "hidden" : "sm:hidden")}>{list}</div>
      <div className={cx(!asLanes && "hidden sm:block")}>{lanes}</div>
    </div>
  );
}
