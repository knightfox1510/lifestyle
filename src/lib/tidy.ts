import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays } from "@/lib/dates";
import { MODULES } from "@/modules/registry";
import { suggestFeature } from "@/modules/tidy";

/** The features you have on (for the tidy prompt) and one hidden feature worth suggesting, with why. */
export async function loadTidy(session: AppSession, today: string) {
  const me = session.userId;
  const available = MODULES.filter((m) => m.href && m.status === "available" && session.isModuleEnabled(m.key));
  const hidden = available.filter((m) => session.isHiddenFor(m.key, me)).map((m) => m.key);
  const shown = available.filter((m) => !session.isHiddenFor(m.key, me)).map((m) => ({ key: m.key, name: m.name }));
  let suggestion: { key: string; name: string; why: string } | null = null;
  if (hidden.length) {
    const db = session.supabase;
    const hid = session.household.id;
    const [plan, goal, lifts, groceries, tasks] = await Promise.all([
      db.from("meal_plan").select("id", { count: "exact", head: true }).eq("household_id", hid).gte("plan_date", addDays(today, -3)).lte("plan_date", addDays(today, 7)),
      db.from("body_goals").select("target_weight_kg").eq("owner_id", me).maybeSingle(),
      db.from("strength_sets").select("id", { count: "exact", head: true }).eq("owner_id", me).gte("performed_on", addDays(today, -30)),
      db.from("grocery_items").select("id", { count: "exact", head: true }).eq("household_id", hid),
      db.from("tasks").select("id", { count: "exact", head: true }).eq("owner_id", me).is("done_at", null),
    ]);
    const s = suggestFeature(hidden, available.map((m) => m.key), {
      mealPlanThisWeek: (plan.count ?? 0) > 0,
      bodyGoal: Boolean((goal.data as { target_weight_kg: number | null } | null)?.target_weight_kg),
      liftsLogged: (lifts.count ?? 0) > 0,
      groceriesUsed: (groceries.count ?? 0) > 0,
      tasksOpen: tasks.count ?? 0,
    }, []);
    if (s) suggestion = { ...s, name: available.find((m) => m.key === s.key)!.name };
  }
  return { shown, suggestion };
}
