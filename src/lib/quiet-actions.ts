"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { addDays, todayIn } from "@/lib/dates";
import type { ActionResult } from "@/lib/types";

/** Start quiet mode from today for `days` days (1–60), replacing any pause that's still on. */
export async function startQuiet(days: number): Promise<ActionResult> {
  const n = z.number().int().min(1).max(60).safeParse(days);
  if (!n.success) return { error: "Pick between 1 and 60 days." };
  const session = await getSession();
  const today = todayIn(session.profile.timezone);
  const until = addDays(today, n.data - 1);
  await session.supabase.from("quiet_periods").delete().eq("owner_id", session.userId).gte("until_date", today).gte("from_date", today);
  await session.supabase.from("quiet_periods").update({ until_date: addDays(today, -1) }).eq("owner_id", session.userId).gte("until_date", today).lt("from_date", today);
  const { error } = await session.supabase.from("quiet_periods").insert({ from_date: today, until_date: until });
  if (error) return { error: "Couldn't start quiet mode. Run the latest database update in Supabase if this keeps happening." };
  revalidatePath("/", "layout");
  return { ok: true, message: n.data === 1 ? "Quiet mode for today." : `Quiet mode for ${n.data} days.` };
}

/** End quiet mode now: today counts as normal again. */
export async function endQuiet(): Promise<ActionResult> {
  const session = await getSession();
  const today = todayIn(session.profile.timezone);
  await session.supabase.from("quiet_periods").delete().eq("owner_id", session.userId).gte("from_date", today);
  const { error } = await session.supabase.from("quiet_periods").update({ until_date: addDays(today, -1) }).eq("owner_id", session.userId).gte("until_date", today);
  if (error) return { error: "Couldn't end it." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Welcome back. Quiet mode is off." };
}
