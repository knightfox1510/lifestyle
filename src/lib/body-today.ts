import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, todayIn } from "@/lib/dates";
import { readiness, readinessReasons, type ReadinessReason } from "@/modules/body/recomp";
import { dowOf, effectiveTargets, loadPlan, planStepsToday, planWeekNo, type BodyPlan } from "@/lib/recomp";
import { dayWithMode, type PlanDay } from "@/modules/recomp/plan";

export type BodyToday = {
  today: string;
  /** Readiness from last night (null without a fresh night or enough history). */
  ready: { score: number; reason: ReadinessReason | null } | null;
  sleep: { minutes: number; deep: number | null } | null;
  steps: { value: number | null; target: number | null } | null;
  weight: { kg: number; change7: number | null } | null;
  session: PlanDay | null;
  plan: BodyPlan | null;
};

/**
 * Your body today in one read, for the Health tab and Today: readiness and its main reason, last night's sleep,
 * steps against the target, weight and its week, and the plan's session. Only what the viewer may see; null if
 * there's nothing at all.
 */
export async function loadBodyToday(session: AppSession, ownerId: string, opts: { plan?: BodyPlan | null } = {}): Promise<BodyToday | null> {
  const today = todayIn(session.profile.timezone);
  const can = (m: string) => session.isModuleEnabled(m) && session.isShown(m) && session.accessTo(m, ownerId) !== "none";
  const db = session.supabase;
  const none = Promise.resolve({ data: null });
  const [wear, metrics, plan, prof] = await Promise.all([
    can("wearables") ? db.from("wearable_daily").select("day, steps, sleep_minutes, deep_sleep_minutes, hrv_ms, resting_hr").eq("owner_id", ownerId).gte("day", addDays(today, -70)).order("day") : none,
    can("body_recomp") ? db.from("body_metrics").select("measured_at, weight_kg").eq("owner_id", ownerId).not("weight_kg", "is", null).gte("measured_at", `${addDays(today, -30)}T00:00:00Z`).order("measured_at") : none,
    opts.plan !== undefined ? Promise.resolve(opts.plan) : can("body_recomp") ? loadPlan(session, ownerId) : Promise.resolve(null),
    ownerId === session.userId ? Promise.resolve({ data: { steps_target: session.profile.steps_target ?? null } }) : db.from("profiles").select("steps_target").eq("id", ownerId).maybeSingle(),
  ]);
  const rows = (wear.data ?? []) as { day: string; steps: number | null; sleep_minutes: number | null; deep_sleep_minutes: number | null; hrv_ms: number | null; resting_hr: number | null }[];
  const last = rows.at(-1);
  const fresh = last && last.day >= addDays(today, -1) ? last : null;
  const r = fresh ? readiness(rows, today) : null;
  const ws = ((metrics.data ?? []) as { measured_at: string; weight_kg: number }[]).map((m) => ({ day: m.measured_at.slice(0, 10), kg: Number(m.weight_kg) }));
  const latest = ws.at(-1);
  const weekAgo = latest ? ws.filter((w) => w.day <= addDays(latest.day, -6)).at(-1) : undefined;
  const todayRow = rows.find((x) => x.day === today);
  const ownTarget = (prof.data as { steps_target?: number | null } | null)?.steps_target ?? null;
  const workout = plan ? dayWithMode(effectiveTargets(plan), plan.week[dowOf(today)], plan.day_modes?.[today] ?? null, planWeekNo(plan, today)).workout : null;
  const out: BodyToday = {
    today,
    ready: r ? { score: r.score, reason: readinessReasons(r)[0] ?? null } : null,
    sleep: fresh?.sleep_minutes != null ? { minutes: fresh.sleep_minutes, deep: fresh.deep_sleep_minutes } : null,
    steps: can("wearables") ? { value: todayRow?.steps ?? null, target: plan ? planStepsToday(plan, today) : ownTarget } : null,
    weight: latest ? { kg: latest.kg, change7: weekAgo ? Math.round((latest.kg - weekAgo.kg) * 10) / 10 : null } : null,
    session: workout,
    plan,
  };
  return out.ready || out.sleep || out.steps?.value != null || out.weight || out.session ? out : null;
}
