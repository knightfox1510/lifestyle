import type { SupplementTiming } from "@/lib/types";

export const TIMING_LABEL: Record<SupplementTiming, string> = {
  morning: "Morning",
  with_meal: "With a meal",
  afternoon: "Afternoon",
  post_workout: "Post-workout",
  evening: "Evening",
  bedtime: "Bedtime",
};

/** Rough clock time for each timing, used to place supplements in Today's schedule ("post-workout" has none: it's whenever you train). */
export const TIMING_TIME: Record<SupplementTiming, string | null> = {
  morning: "08:00",
  with_meal: "13:30",
  afternoon: "15:00",
  post_workout: null,
  evening: "19:00",
  bedtime: "22:00",
};

/** The person's own clock times (Settings → Supplement times) over the defaults. */
export function timingTimes(overrides?: Record<string, string> | null): Record<SupplementTiming, string | null> {
  const out = { ...TIMING_TIME };
  for (const [k, v] of Object.entries(overrides ?? {})) {
    if (k in out && typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) out[k as SupplementTiming] = v;
  }
  return out;
}

/** A supplement's schedule, starting on schedule_start (or the day it was added). */
export function supplementRepeat(x: { days_of_week?: number[] | null; repeat_every_days?: number | null; schedule_start?: string | null; created_at?: string }, tzDate?: (iso: string) => string) {
  return {
    days_of_week: x.days_of_week ?? null,
    repeat_every_days: x.repeat_every_days ?? null,
    start: x.schedule_start ?? (x.created_at ? (tzDate ? tzDate(x.created_at) : x.created_at.slice(0, 10)) : null),
  };
}

/**
 * How long a supplement's stock lasts, counting one per dose on the days it's due (from `dueDays`, the next 60 days
 * it's due). Null without a stock count. Goes on the refill list at ten days or less, like medicines.
 */
export function supplementRefill(stock: number | null, dueDays: string[], today: string, leadDays = 3) {
  if (stock === null) return null;
  const i = dueDays.findIndex((_, n) => n >= stock);
  const daysLeft = i === -1 ? null : Math.max(0, Math.round((Date.parse(dueDays[i]) - Date.parse(today)) / 864e5));
  const perWeek = dueDays.filter((d) => Date.parse(d) - Date.parse(today) < 7 * 864e5).length;
  const orderBy = daysLeft === null ? null : new Date(Date.parse(today) + Math.max(0, daysLeft - leadDays) * 864e5).toISOString().slice(0, 10);
  return { stock, daysLeft, orderBy, monthSupply: perWeek ? Math.ceil((perWeek * 30) / 7) : null, low: daysLeft !== null && daysLeft <= 5 };
}
