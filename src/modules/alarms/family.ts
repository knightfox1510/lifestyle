/**
 * Telling family about a late dose: which of today's dose times are still unmarked `after` minutes on, so the
 * people the person shares Medicines with get one quiet heads-up per time. Never says which medicine. Pure.
 */
import type { Medicine, MedicineDose } from "@/lib/types";
import { isScheduledOn, timesOn } from "@/modules/medicines/logic";
import { inWindow, toMinutes } from "@/modules/notifications/timing";

export type LateSlot = { time: string; medicineIds: string[] };

export function lateDoses(o: {
  medicines: Medicine[];
  doses: Pick<MedicineDose, "medicine_id" | "scheduled_time">[];
  /** Slots skipped on purpose when closing the day ("dose:<id>:<time>"). */
  skipped: Set<string>;
  today: string;
  now: string;
  after: number;
}): LateSlot[] {
  const byTime = new Map<string, string[]>();
  for (const m of o.medicines) {
    if (!isScheduledOn(m, o.today)) continue;
    for (const t of timesOn(m, o.today)) {
      const marked = o.doses.some((d) => d.medicine_id === m.id && d.scheduled_time === t);
      if (marked || o.skipped.has(`dose:${m.id}:${t}`)) continue;
      // Only on the run that falls `after` minutes past the dose (the job runs every 5 minutes; one message per time).
      if (toMinutes(t) + o.after >= 24 * 60 || !inWindow(o.now, toMinutes(t) + o.after)) continue;
      byTime.set(t, [...(byTime.get(t) ?? []), m.id]);
    }
  }
  return [...byTime.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([time, medicineIds]) => ({ time, medicineIds }));
}
