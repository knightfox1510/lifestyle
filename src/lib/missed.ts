import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, dayOfWeek } from "@/lib/dates";
import { planDayOn, type BodyPlan } from "@/lib/recomp";
import { CARDIO_NOTE } from "@/modules/recomp/done";

/** The latest gym day this week with nothing logged, when today has no gym session of its own. */
export async function missedSession(session: AppSession, plan: BodyPlan, today: string): Promise<{ date: string; title: string } | null> {
  if (planDayOn(plan, today).workout.kind === "strength") return null;
  const monday = addDays(today, -((dayOfWeek(today) + 6) % 7));
  const days = Array.from({ length: 6 }, (_, i) => addDays(today, -(i + 1))).filter((d) => d >= monday && d >= plan.started_on && planDayOn(plan, d).workout.kind === "strength");
  if (!days.length) return null;
  const [lifts, logs] = await Promise.all([
    session.supabase.from("strength_sets").select("performed_on").eq("owner_id", session.userId).gte("performed_on", monday).limit(1000),
    session.supabase.from("workout_logs").select("performed_on, kind, notes").eq("owner_id", session.userId).eq("status", "done").gte("performed_on", monday).limit(500),
  ]);
  // A gym day done as cardio instead is covered too.
  const gym = ((logs.data ?? []) as { performed_on: string; kind: string; notes: string | null }[]).filter((l) => l.kind === "gym" || (l.notes === CARDIO_NOTE && planDayOn(plan, l.performed_on).workout.kind === "strength"));
  const trained = [...((lifts.data ?? []) as { performed_on: string }[]), ...gym].map((x) => x.performed_on);
  // Each session done this week (on any day) covers one planned day.
  const missed = days.length - new Set(trained).size;
  return missed > 0 ? { date: days[0], title: planDayOn(plan, days[0]).workout.title } : null;
}
