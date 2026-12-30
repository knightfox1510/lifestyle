"use client";

import { useOptimistic } from "react";
import { Button, cx } from "@/components/ui";
import { PillIcon } from "@/components/pill-icon";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { TIMING_LABEL } from "@/modules/supplements/meta";
import type { Supplement } from "@/lib/types";
import { toggleSupplement } from "@/app/(app)/supplements/actions";
import { useSafeTransition } from "@/lib/use-safe";

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * Tap-to-tick checklist for one day, grouped by time of day with each group's clock time, a due/late mark and
 * "Take all". Shared by the page and the Home widget (which passes grouped=false).
 */
export function SupplementChecklist({
  supplements,
  takenIds,
  ownerId,
  date,
  canWrite,
  grouped = true,
  times,
  now,
}: {
  supplements: Supplement[];
  takenIds: string[];
  ownerId: string;
  date: string;
  canWrite: boolean;
  grouped?: boolean;
  /** Clock time of each timing ("morning" → "08:00"), to show and to mark what's due. */
  times?: Record<string, string | null>;
  /** The time now, when the list is for today. */
  now?: string;
}) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [taken, setTaken] = useOptimistic(new Set(takenIds), (state, change: { ids: string[]; on: boolean }) => {
    const next = new Set(state);
    for (const id of change.ids) {
      if (change.on) next.add(id);
      else next.delete(id);
    }
    return next;
  });
  const set = (items: Supplement[], on: boolean) =>
    start(async () => {
      setTaken({ ids: items.map((s) => s.id), on });
      for (const s of items) {
        const r = await toggleSupplement(s.id, ownerId, date, on);
        if (r.error) { toast(r.error, { tone: "error" }); return; }
      }
      if (items.length > 1) toast(t("{n} supplements taken", { n: items.length }), { kind: "dose" });
    });

  const groups = grouped
    ? Object.entries(TIMING_LABEL)
        .map(([timing, label]) => ({ timing, label, items: supplements.filter((s) => s.timing === timing) }))
        .filter((g) => g.items.length)
    : [{ timing: "", label: "", items: supplements }];

  return (
    <div className="space-y-3">
      {groups.map((g) => {
        const left = g.items.filter((s) => !taken.has(s.id));
        const time = times?.[g.timing] ?? null;
        const late = now && time && left.length ? toMin(now) - toMin(time) : null;
        return (
          <div key={g.label || "all"}>
            {g.label ? (
              <div className="mb-1 flex min-h-8 items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                  {t(g.label)}{time ? <span className="ml-1.5 font-mono normal-case tracking-normal">{time}</span> : null}
                </p>
                {late !== null && late > 60 ? <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger">{t("late")}</span>
                  : late !== null && late >= 0 ? <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">{t("now")}</span> : null}
                {!left.length ? <span className="text-xs text-accent">✓</span> : null}
                {canWrite && left.length > 1 ? (
                  <Button size="sm" variant="secondary" className="ml-auto" disabled={pending} onClick={() => set(left, true)}>{t("Take all {n}", { n: left.length })}</Button>
                ) : null}
              </div>
            ) : null}
            <ul className="space-y-1">
              {g.items.map((s) => {
                const on = taken.has(s.id);
                const look = s as { pill_shape?: string | null; pill_color?: string | null };
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      disabled={!canWrite}
                      aria-pressed={on}
                      onClick={() => set([s], !on)}
                      className={cx(
                        "flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm transition",
                        on ? "border-accent/40 bg-accent-soft" : "border-border bg-surface hover:bg-surface-2",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cx(
                          "flex size-5 shrink-0 items-center justify-center rounded-md border text-xs",
                          on ? "border-accent bg-accent text-accent-fg" : "border-border",
                        )}
                      >
                        {on ? "✓" : ""}
                      </span>
                      <span className="shrink-0"><PillIcon shape={look.pill_shape ?? null} color={look.pill_color ?? null} size={24} /></span>
                      <span className={cx("min-w-0 flex-1 truncate font-medium", on && "font-normal text-fg-muted line-through")}>{s.name}</span>
                      {s.dose ? <span className="shrink-0 text-xs text-fg-muted">{s.dose}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
