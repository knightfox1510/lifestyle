import { addDays, dayOfWeek } from "@/lib/dates";
import { isDueOn } from "@/modules/schedule";
import { amountOn, averageAmount, hasCycle } from "@/modules/medicines/cycle";
import type { Medicine, MedicineDose } from "@/lib/types";

/** The dose times on `date`: the weekend times on Saturday and Sunday when set, else the usual times. */
export function timesOn(med: Pick<Medicine, "times" | "weekend_times">, date: string): string[] {
  const dow = dayOfWeek(date);
  return (dow === 0 || dow === 6) && med.weekend_times?.length ? med.weekend_times : med.times;
}

export function isScheduledOn(med: Medicine, date: string): boolean {
  if (!med.active || timesOn(med, date).length === 0) return false;
  if (med.end_date && date > med.end_date) return false;
  // A break in a dose cycle (dose 0) means nothing to take that day.
  if (hasCycle(med) && amountOn(med, date) <= 0) return false;
  return isDueOn({ days_of_week: med.days_of_week, repeat_every_days: med.repeat_every_days ?? null, start: med.start_date }, date);
}

/** Active and within its start/end dates on `date` (as-needed medicines included). */
export function isCurrentOn(med: Medicine, date: string): boolean {
  return med.active && med.start_date <= date && (!med.end_date || date <= med.end_date);
}

/** Active but not started yet on `date` (e.g. a course that begins next week). */
export function isUpcomingOn(med: Medicine, date: string): boolean {
  return med.active && med.start_date > date;
}

export type DoseSlot = { medicine: Medicine; time: string; dose: MedicineDose | null };

export function slotsForDay(meds: Medicine[], doses: MedicineDose[], date: string): DoseSlot[] {
  const slots: DoseSlot[] = [];
  for (const med of meds) {
    if (!isScheduledOn(med, date)) continue;
    for (const time of [...timesOn(med, date)].sort()) {
      const dose =
        doses.find((d) => d.medicine_id === med.id && d.scheduled_date === date && d.scheduled_time === time) ?? null;
      slots.push({ medicine: med, time, dose });
    }
  }
  return slots.sort((a, b) => a.time.localeCompare(b.time) || a.medicine.name.localeCompare(b.medicine.name));
}

/** Scheduled vs taken over the given days (days before today only count if fully past). */
export function adherence(meds: Medicine[], doses: MedicineDose[], days: string[]) {
  let scheduled = 0;
  let taken = 0;
  for (const date of days) {
    for (const s of slotsForDay(meds, doses, date)) {
      scheduled += 1;
      if (s.dose?.status === "taken") taken += 1;
    }
  }
  return { scheduled, taken, pct: scheduled ? Math.round((taken / scheduled) * 100) : null };
}

/** Average units used per day, allowing for chosen weekdays or "every N days". */
export function unitsPerDay(med: Pick<Medicine, "dose_amount" | "times" | "weekend_times" | "days_of_week" | "repeat_every_days" | "start_date" | "dose_steps" | "dose_steps_repeat">, from?: string) {
  // Weekend times: 5 weekdays at the usual count, 2 weekend days at theirs.
  const perDay = med.weekend_times?.length ? (5 * med.times.length + 2 * med.weekend_times.length) / 7 : med.times.length;
  const perDose = averageAmount(med, from) * Math.max(perDay, 0);
  const share = med.days_of_week?.length ? med.days_of_week.length / 7 : med.repeat_every_days && med.repeat_every_days > 1 ? 1 / med.repeat_every_days : 1;
  return perDose * share;
}

/**
 * Stock left, roughly how many days that lasts, whether it's time to reorder,
 * the last day to order (a few days before it runs out) and how much covers
 * a month.
 */
export function refillInfo(med: Medicine, today?: string, leadDays = 3) {
  if (med.stock_count === null) return null;
  const perDay = unitsPerDay(med, today);
  // With a dose cycle, count forward day by day (2 tablets this fortnight, 1 the next), not by the average.
  const daysLeft = hasCycle(med) && today ? daysOfStock(med, today) : perDay > 0 ? Math.floor(med.stock_count / perDay) : null;
  const low =
    (med.refill_threshold !== null && med.stock_count <= med.refill_threshold) || (daysLeft !== null && daysLeft <= 5);
  const orderBy = today && daysLeft !== null ? addDays(today, Math.max(0, daysLeft - leadDays)) : null;
  const monthSupply = perDay > 0 ? Math.ceil(perDay * 30) : null;
  return { stock: med.stock_count, daysLeft, low, orderBy, monthSupply };
}

/** Days the stock lasts from `today`, following the dose cycle (up to two years). */
function daysOfStock(med: Medicine, today: string): number | null {
  let left = Number(med.stock_count ?? 0);
  for (let i = 0; i < 730; i++) {
    const d = addDays(today, i);
    if (med.end_date && d > med.end_date) return null;
    if (!isScheduledOn(med, d)) continue;
    left -= amountOn(med, d) * timesOn(med, d).length;
    if (left < 0) return i;
  }
  return null;
}

/** "2 tablets"; with a dose cycle, the amount on `date` (today if not given). */
export function doseLabel(med: Medicine, date?: string) {
  const n = date && hasCycle(med) ? amountOn(med, date) : Number(med.dose_amount);
  const amount = Number.isInteger(n) ? n : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${amount} ${med.dose_unit}${n === 1 || med.dose_unit.endsWith("s") ? "" : "s"}`;
}

export const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
