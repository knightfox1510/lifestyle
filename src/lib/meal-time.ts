import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, localTime, startOfLocalDayIso, todayIn, zonedIso } from "@/lib/dates";
import { hhmm, lateMealAt, usualTime, type MealSlot } from "@/modules/day/meal-time";

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/**
 * For a meal logged now with no time given: if it's well past the meal's usual window (breakfast at 11:40), the
 * time it was probably eaten, today at your usual time for it (from the last 30 days, else a default). Null to
 * log it now.
 */
export async function lateEatenAt(session: AppSession, ownerId: string, meal: string): Promise<{ iso: string; time: string } | null> {
  const tz = session.profile.timezone;
  const now = mins(localTime(new Date(), tz));
  if (lateMealAt(meal, now, null) === null) return null;
  const today = todayIn(tz);
  const { data } = await session.supabase.from("food_entries").select("eaten_at").eq("owner_id", ownerId).eq("meal", meal)
    .gte("eaten_at", startOfLocalDayIso(addDays(today, -30))).lt("eaten_at", startOfLocalDayIso(today)).limit(300);
  const history = ((data ?? []) as { eaten_at: string }[]).map((e) => mins(localTime(e.eaten_at, tz)));
  const at = lateMealAt(meal, now, usualTime(history, meal as MealSlot));
  if (at === null) return null;
  const time = hhmm(at);
  return { iso: zonedIso(today, time, tz), time };
}
