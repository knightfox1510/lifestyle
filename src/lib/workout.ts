import { findExercise } from "@/modules/fitness/library";
import "server-only";

import type { AppSession } from "@/lib/session";
import { addDays, dayOfWeek, todayIn } from "@/lib/dates";
import { loadPlan, planDayOn, type BodyPlan } from "@/lib/recomp";
import { loadBodyToday } from "@/lib/body-today";
import { sessionExercises, type PlanDay } from "@/modules/recomp/plan";
import { exerciseInfo, setsByMuscle, type StrengthSet } from "@/modules/body/muscles";
import { DEFAULT_GYM, type Gym, type LiftDay, type LiftSet } from "@/modules/fitness/workout";
import { toLogged, type LogRow, type LoggedWorkout } from "@/modules/fitness/log";

export type Spec = { id: string; name: string; sets: number; reps: string };
export type WorkoutData = {
  past: { day: string; ids: string[] }[];
  date: string;
  today: string;
  ownerId: string;
  day: PlanDay;
  plan: Spec[];
  /** The same session with only your body and dumbbells (travelling, or a home day). */
  away: Spec[];
  /** Past sessions of every lift, newest first, keyed by exercise name. */
  history: Record<string, LiftDay[]>;
  /** What's already saved for this day, by exercise name. */
  done: Record<string, LiftSet[]>;
  gym: Gym;
  notes: Record<string, string>;
  hurts: string[];
  ready: number | null;
  /** A gym workout already saved for the day (from this screen or the band). */
  finished: { minutes: number | null; band: boolean } | null;
  partner: { id: string; name: string; logged: number } | null;
  me: string;
  tz: string;
  /** Other workouts already logged that day (walks, cardio, classes). */
  logs: { id: string; kind: string; title: string; duration_minutes: number | null; notes: string | null; external_id: string | null }[];
  logged: LoggedWorkout[];
  weekSets: Partial<Record<string, number>>;
};

/** The last few days of lifting, to do one again. */
function recentSessions(sets: StrengthSet[], before: string) {
  const days = new Map<string, Set<string>>();
  for (const s of sets) {
    if (s.performed_on >= before) continue;
    const e = findExercise(s.exercise);
    if (!e) continue;
    const list = days.get(s.performed_on) ?? days.set(s.performed_on, new Set()).get(s.performed_on)!;
    list.add(e.id);
  }
  return [...days].slice(0, 4).map(([day, ids]) => ({ day, ids: [...ids] }));
}

/** Everything the workout screen needs for a day: yours, or your partner's when they let you log for them. */
export async function loadWorkout(session: AppSession, date: string, who: string | null): Promise<{ plan: BodyPlan; data: WorkoutData } | null> {
  const me = session.userId;
  const plan = await loadPlan(session, me);
  if (!plan) return null;
  const today = todayIn(session.profile.timezone);
  const other = session.members.find((m) => m.user_id !== me && session.accessTo("fitness", m.user_id) === "write") ?? null;
  const ownerId = other && who === other.user_id ? other.user_id : me;
  const db = session.supabase;
  const day = planDayOn(plan, date).workout;
  const monday = addDays(date, -((dayOfWeek(date) + 6) % 7));
  const [rows, logs, theirs, body] = await Promise.all([
    db.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps, created_at").eq("owner_id", ownerId).gte("performed_on", addDays(date, -180)).lte("performed_on", date).order("performed_on", { ascending: false }).order("created_at").limit(4000),
    db.from("workout_logs").select("id, kind, title, external_id, duration_minutes, notes, performed_on, created_at, started_at, treadmill").eq("owner_id", ownerId).eq("performed_on", date).eq("status", "done").order("created_at").limit(100),
    other ? db.from("strength_sets").select("exercise").eq("owner_id", ownerId === me ? other.user_id : me).eq("performed_on", date).limit(200) : Promise.resolve({ data: [] as { exercise: string }[] }),
    ownerId === me && date === today ? loadBodyToday(session, me, { plan }).catch(() => null) : Promise.resolve(null),
  ]);
  const sets = (rows.data ?? []) as (StrengthSet & { created_at: string })[];
  const history: Record<string, LiftDay[]> = {};
  const done: Record<string, LiftSet[]> = {};
  for (const s of sets) {
    const name = exerciseInfo(s.exercise)?.name ?? s.exercise;
    const set = { weight: s.weight_kg === null ? null : Number(s.weight_kg), reps: s.reps };
    if (s.performed_on === date) { (done[name] ??= []).push(set); continue; }
    const list = (history[name] ??= []);
    const last = list.at(-1);
    if (last?.day === s.performed_on) last.sets.push(set);
    else if (list.length < 4) list.push({ day: s.performed_on, sets: [set] });
  }
  const spec = (x: { id: string; name: string; sets: number; reps: string }) => ({ id: x.id, name: x.name, sets: x.sets, reps: x.reps });
  const dayLogs = (logs.data ?? []) as (LogRow & { notes: string | null })[];
  const log = dayLogs.find((l) => l.kind === "gym");
  return {
    plan,
    data: {
      date, today, ownerId, me, day,
      tz: session.profile.timezone,
      logs: dayLogs.filter((l) => l.kind !== "gym").map((l) => ({ id: l.id, kind: l.kind, title: l.title, duration_minutes: l.duration_minutes, notes: l.notes, external_id: l.external_id })),
      logged: dayLogs.filter((l) => l.kind !== "gym").map((l) => toLogged(l, session.profile.timezone)),
      plan: (day.exercises ?? []).filter((x) => !plan.setup.hurts?.includes(x.id)).map(spec),
      away: day.session ? (sessionExercises(day.session, day.minutes, new Set(["bodyweight", "dumbbell"]), plan.setup.limits, 0, plan.setup.hurts) ?? []).map(spec) : [],
      history, done,
      past: recentSessions(sets, date),
      gym: plan.setup.gym ?? DEFAULT_GYM,
      notes: plan.setup.exerciseNotes ?? {},
      hurts: plan.setup.hurts ?? [],
      ready: body?.ready?.score ?? null,
      finished: log ? { minutes: log.duration_minutes, band: Boolean(log.external_id) } : null,
      partner: other ? { id: other.user_id, name: other.display_name, logged: new Set(((theirs.data ?? []) as { exercise: string }[]).map((r) => r.exercise)).size } : null,
      weekSets: setsByMuscle(sets.filter((s) => s.performed_on >= monday), monday),
    },
  };
}
