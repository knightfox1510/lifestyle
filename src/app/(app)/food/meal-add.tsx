"use client";

import { buttonClass, cx } from "@/components/ui";
import type { Meal } from "@/lib/types";
import { useT } from "@/lib/i18n/client";
import { useAddFood } from "./add-sheet";

/** A meal's heading with its "＋ Add", which opens the add sheet set to that meal. */
export function MealAdd({ meal, partner, emptyLabel, children }: {
  meal: Meal;
  /** Someone whose same meal can be copied. */
  partner?: string | null;
  /** Shown as a big "＋ Log breakfast" button while the meal is empty. */
  emptyLabel?: string;
  children: React.ReactNode;
}) {
  const t = useT();
  const open = useAddFood();
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        {children}
        <button type="button" onClick={() => open(meal)} aria-haspopup="dialog" className={cx(buttonClass("soft", "sm"), "relative")}>
          ＋ {t("Add")}
          {partner ? <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-accent" aria-hidden /> : null}
        </button>
      </div>
      {emptyLabel ? (
        <button type="button" onClick={() => open(meal)} className="pressable mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-sm text-fg-muted hover:border-accent hover:text-accent">
          ＋ {emptyLabel}
          {partner ? <span className="text-xs">· {t("or copy")} {partner}</span> : null}
        </button>
      ) : null}
    </>
  );
}
