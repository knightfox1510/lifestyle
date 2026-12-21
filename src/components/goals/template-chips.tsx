"use client";

import { useT } from "@/lib/i18n/client";
import { GOAL_TEMPLATES, type GoalTemplate } from "@/modules/goals/templates";

/** A row of ready-made goals. Picking one fills the form, which can still be edited before saving. */
export function TemplateChips({ onPick, picked }: { onPick: (t: GoalTemplate) => void; picked?: string | null }) {
  const t = useT();
  return (
    <div className="space-y-1.5">
      <p className="text-[12px] text-fg-muted">{t("Start from an idea")}</p>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {GOAL_TEMPLATES.map((g) => (
          <button
            key={g.key}
            type="button"
            onClick={() => onPick(g)}
            aria-pressed={picked === g.key}
            className={`pressable shrink-0 rounded-full border px-3 py-1.5 text-[13px] ${picked === g.key ? "border-accent bg-accent-soft text-fg" : "border-border text-fg-muted hover:text-fg"}`}
          >
            <span aria-hidden>{g.emoji}</span> {t(g.title)}
          </button>
        ))}
      </div>
    </div>
  );
}
