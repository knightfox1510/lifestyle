import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { quietDates } from "@/lib/streak";

export type QuietPeriod = { id: string; from_date: string; until_date: string };

/** Someone's quiet periods since a date (missing table on an old database = none). */
export async function quietPeriods(db: SupabaseClient, userId: string, since: string): Promise<QuietPeriod[]> {
  const { data, error } = await db.from("quiet_periods").select("id, from_date, until_date").eq("owner_id", userId).gte("until_date", since).order("from_date");
  return error ? [] : ((data ?? []) as QuietPeriod[]);
}

/** The pause covering `day`, if any. */
export const quietOn = (periods: QuietPeriod[], day: string) => periods.find((p) => p.from_date <= day && p.until_date >= day) ?? null;

export { quietDates };
