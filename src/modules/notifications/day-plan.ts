/** Which reminders from today's planned day are due now: walks at their time, the session 15 minutes before, bed 30 before. Pure. */
import type { ScheduleItem } from "@/modules/recomp/schedule";

export type DayReminder = { key: string; kind: "walk" | "workout" | "bed"; at: number; item: ScheduleItem };

const LEAD = { walk: 0, workout: 15, bed: 30 } as const;

export function dueDayReminders(o: { items: ScheduleItem[]; now: number; window: number; trained: boolean; stepsDone: boolean }): DayReminder[] {
  let walks = 0;
  return o.items.flatMap((item) => {
    const kind = item.kind === "walk" || item.kind === "workout" || item.kind === "bed" ? item.kind : null;
    if (!kind || item.done) return [];
    // A walk keeps its place in the day as its key, so a meeting moving it doesn't remind twice.
    const key = kind === "walk" ? `walk:${++walks}` : kind;
    if ((kind === "walk" && o.stepsDone) || (kind === "workout" && o.trained)) return [];
    // A bedtime after midnight is reminded on that side of midnight.
    const target = (((item.at - LEAD[kind]) % 1440) + 1440) % 1440;
    return o.now >= target && o.now < target + o.window ? [{ key, kind, at: item.at, item }] : [];
  });
}
