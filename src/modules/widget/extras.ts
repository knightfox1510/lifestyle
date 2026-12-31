/**
 * Optional extra blocks for the phone-widget summary (food, weight, steps,
 * cooking, fitness, coming up). Pure shaping, no I/O. Each block is only
 * built when its section is asked for and its module is on.
 */
import { addDays, dayOfWeek } from "@/lib/dates";
import type { Chore, FitnessClass, Goal, GoalMilestone, Jar, LibraryItem, Occasion, Task, WorkoutLog } from "@/lib/types";
import { dueIn, sortChores } from "@/modules/chores/logic";
import { nextMilestones, overallProgress } from "@/modules/goals/logic";
import { balance, jarPct } from "@/modules/jars/logic";
import { readPct } from "@/modules/library/logic";
import { classesOn } from "@/modules/fitness/meta";
import { occasionInfo } from "@/modules/occasions/logic";
import { daysUntil } from "@/modules/pantry/match";
import { camps, climbAt } from "@/modules/body/climb";
import { goalPace, recompVerdict, type GoalPace, type Verdict } from "@/modules/body/recomp";
import { prEvents, type LiftRow } from "@/modules/body/records";

export type FoodBlock = { kcal: number; goal: number | null; protein: number; proteinGoal: number | null; carbs: number; fat: number };
export type WeightBlock = { kg: number | null; target: number | null; /** Change over about a week (newer apps). */ change7?: number | null; /** The body plan's session today ("Upper body · 45 min", "Rest day"). */ session?: string | null };
export type StepsBlock = {
  day: string; steps: number | null; sleepMin: number | null; restingHr: number | null;
  /** Newer apps: deep sleep, the step target (plan's or your own), readiness and what pulled it down most. */
  deepMin?: number | null; target?: number | null; readiness?: number | null; reason?: string | null;
};
export type CookingBlock = { plan: { meal: string; title: string }[]; expiring: { name: string; days: number }[] };
export type FitnessBlock = { classes: { id: string; name: string; time: string; status: "done" | "skipped" | null }[] };
export type UpcomingItem = { kind: "maintenance" | "document" | "subscription" | "occasion"; label: string; days: number };

export type Extras = {
  food?: FoodBlock;
  weight?: WeightBlock;
  steps?: StepsBlock;
  cooking?: CookingBlock;
  fitness?: FitnessBlock;
  upcoming?: UpcomingItem[];
  goals?: GoalsBlock;
  plan?: PlanBlock;
  chores?: ChoresBlock;
  jars?: JarBlock[];
  reading?: ReadingBlock[];
  body?: BodyBlock;
};

/** Recomposition at a glance: readiness, today's protein, the weight trend and lifting days this week. Numbers only, no names. */
export type BodyBlock = {
  readiness: number | null; call: "hard" | "normal" | "easy" | null; protein: number; proteinGoal: number | null; kgPerWeek: number | null; liftDays: number;
  /** The goal as a climb: how far up (0–100), the summit and the next camp. Null without a goal. */
  climb: { pct: number; target: number; nextCamp: number | null } | null;
  /** The 4-week fat-loss verdict (see recompVerdict). */
  verdict?: Verdict;
  /** Against the goal's date: status, expected finish and the pace needed. Null without a goal. */
  pace?: { status: GoalPace["status"]; eta: string | null; needKgPerWeek: number | null; kgToGo: number } | null;
  /** The newest lifting record of the last 7 days, by estimated one-rep max. */
  record?: { exercise: string; e1rm: number; weight: number; reps: number; date: string } | null;
  /** The last 8 weeks, oldest first: W lost weight, D held (within 0.1 kg), L gained, "-" no weigh-ins. */
  weeks?: string[];
};

export function buildBody(o: {
  readiness: number | null; protein: number; proteinGoal: number | null; kgPerWeek: number | null; liftDays: number;
  goal?: { start: number; target: number; latest: number; milestones: number[]; targetDate?: string | null } | null;
  /** For the extra fields; leave out to get the original block. */
  today?: string; latest?: number | null; weights?: { date: string; value: number }[]; lifts?: LiftRow[];
}): BodyBlock {
  const call = o.readiness === null ? null : o.readiness >= 70 ? "hard" : o.readiness >= 50 ? "normal" : "easy";
  const g = o.goal && o.goal.start !== o.goal.target ? o.goal : null;
  const climb = g ? { pct: Math.round(climbAt(g.start, g.target, g.latest) * 100), target: g.target, nextCamp: camps(g.start, g.target, g.latest, g.milestones).find((c) => !c.reached)?.kg ?? null } : null;
  const base: BodyBlock = { readiness: o.readiness, call, protein: Math.round(o.protein), proteinGoal: o.proteinGoal, kgPerWeek: o.kgPerWeek, liftDays: o.liftDays, climb };
  if (!o.today) return base;
  const latest = o.latest ?? null;
  const pace = g && latest !== null
    ? (({ status, eta, needKgPerWeek, kgToGo }) => ({ status, eta, needKgPerWeek, kgToGo }))(goalPace({ latest, target: g.target, targetDate: g.targetDate ?? null, today: o.today, rate: o.kgPerWeek, bodyFat: null, targetBodyFat: null }))
    : null;
  const recent = prEvents(o.lifts ?? []).filter((e) => e.date >= addDays(o.today!, -6)).at(-1);
  return {
    ...base,
    verdict: recompVerdict({ weightRate: o.kgPerWeek, weightKg: latest, fatRate: null }),
    pace,
    record: recent ? { exercise: recent.exercise, e1rm: Math.round(recent.e1rm * 10) / 10, weight: recent.weight, reps: recent.reps, date: recent.date } : null,
    weeks: weekResults(o.weights ?? [], o.today),
  };
}

/** Eight weeks of weigh-ins as results, oldest first: each week's average against the week before. */
export function weekResults(points: { date: string; value: number }[], today: string): string[] {
  const avg = (from: string, to: string) => {
    const v = points.filter((p) => p.date >= from && p.date <= to).map((p) => p.value);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const out: string[] = [];
  for (let i = 7; i >= 0; i--) {
    const end = addDays(today, -7 * i);
    const now = avg(addDays(end, -6), end);
    const before = avg(addDays(end, -13), addDays(end, -7));
    if (now === null || before === null) out.push("-");
    else out.push(now - before <= -0.1 ? "W" : now - before >= 0.1 ? "L" : "D");
  }
  return out;
}

// ---- planner blocks. Goals, jars and books are not redacted in "private" mode: they hold no health data.
export type GoalsBlock = { pct: number; active: number; done: number; next: { id: string; title: string; goal: string; area: string; days: number | null }[] };
export type PlanBlock = { tasks: { id: string; title: string; start: string | null; min: number; done: boolean; goal: string | null }[]; done: number; total: number; focusMin: number };
export type ChoresBlock = { due: { id: string; name: string; emoji: string | null; points: number; days: number; turn: "you" | "them" | "none" }[]; weekYou: number; weekThem: number };
export type JarBlock = { id: string; name: string; emoji: string | null; pct: number; saved: number; target: number; currency: string; shared: boolean };
export type ReadingBlock = { id: string; title: string; kind: string; pct: number | null; page: number; total: number | null };

/** Sections that cost extra queries. Not part of the default call. */
export const EXTRA_SECTIONS = ["food", "weight", "steps", "cooking", "fitness", "upcoming", "goals", "plan", "chores", "jars", "reading", "body"] as const;
export type ExtraSection = (typeof EXTRA_SECTIONS)[number];

type Entry = { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null };

export function buildFood(entries: Entry[], goals: { calories: number | null; protein_g: number | null } | null): FoodBlock {
  const sum = (f: (e: Entry) => number | null) => Math.round(entries.reduce((a, e) => a + Number(f(e) ?? 0), 0));
  return {
    kcal: sum((e) => e.calories),
    goal: goals?.calories ?? null,
    protein: sum((e) => e.protein_g),
    proteinGoal: goals?.protein_g ?? null,
    carbs: sum((e) => e.carbs_g),
    fat: sum((e) => e.fat_g),
  };
}

export function buildFitness(classes: FitnessClass[], logs: Pick<WorkoutLog, "class_id" | "status">[], today: string): FitnessBlock {
  return {
    classes: classesOn(classes, today).map((c) => ({
      id: c.id,
      name: c.name,
      time: c.start_time,
      status: logs.find((l) => l.class_id === c.id)?.status ?? null,
    })),
  };
}

export function buildUpcoming(
  src: {
    maintenance?: { title: string; next_due_on: string | null }[];
    documents?: { title: string; expires_on: string | null }[];
    subscriptions?: { name: string; next_renewal_on: string | null }[];
    occasions?: Occasion[];
  },
  today: string,
  limit = 8,
): UpcomingItem[] {
  const items: UpcomingItem[] = [];
  const add = (kind: UpcomingItem["kind"], label: string, date: string | null) => {
    const days = daysUntil(date, today);
    if (days !== null) items.push({ kind, label, days });
  };
  for (const m of src.maintenance ?? []) add("maintenance", m.title, m.next_due_on);
  for (const d of src.documents ?? []) add("document", `${d.title} expires`, d.expires_on);
  for (const s of src.subscriptions ?? []) add("subscription", `${s.name} renews`, s.next_renewal_on);
  for (const o of src.occasions ?? []) {
    const info = occasionInfo(o, today);
    if (info.inDays !== null && info.inDays <= 30) items.push({ kind: "occasion", label: info.label ? `${o.title} · ${info.label}` : o.title, days: info.inDays });
  }
  return items.sort((a, b) => a.days - b.days).slice(0, limit);
}

export function buildCooking(
  plan: { meal: string; recipe_id: string | null; title: string | null }[],
  titles: Map<string, string>,
  pantry: { name: string; expires_on: string | null }[],
  today: string,
): CookingBlock {
  const order = ["breakfast", "lunch", "snack", "dinner"];
  return {
    plan: plan
      .map((p) => ({ meal: p.meal, title: (p.recipe_id ? titles.get(p.recipe_id) : null) ?? p.title ?? "Recipe" }))
      .sort((a, b) => order.indexOf(a.meal) - order.indexOf(b.meal)),
    expiring: pantry
      .map((p) => ({ name: p.name, days: daysUntil(p.expires_on, today) }))
      .filter((p): p is { name: string; days: number } => p.days !== null && p.days <= 3)
      .sort((a, b) => a.days - b.days)
      .slice(0, 6),
  };
}

/** Overall climb plus the first open step of the next few active goals. */
export function buildGoals(goals: Goal[], milestones: GoalMilestone[], today: string): GoalsBlock {
  const withSteps = goals.map((goal) => ({ goal, milestones: milestones.filter((m) => m.goal_id === goal.id) }));
  const o = overallProgress(withSteps);
  return {
    pct: o.pct,
    active: o.active,
    done: o.done,
    next: nextMilestones(withSteps, today, 4).map((n) => ({ id: n.milestone.id, title: n.milestone.title, goal: n.goal.title, area: n.goal.area, days: n.inDays })),
  };
}

/** Today's planned tasks in clock order (untimed last), done ones kept so the widget can show the tick. */
export function buildPlan(tasks: Task[], titles: Map<string, string>, focusMin: number): PlanBlock {
  const sorted = [...tasks].sort((a, b) => (a.planned_start ?? "99:99").localeCompare(b.planned_start ?? "99:99") || a.created_at.localeCompare(b.created_at));
  return {
    tasks: sorted.map((t) => ({ id: t.id, title: t.title, start: t.planned_start ? t.planned_start.slice(0, 5) : null, min: t.est_minutes, done: Boolean(t.done_at), goal: t.goal_id ? titles.get(t.goal_id) ?? null : null })),
    done: sorted.filter((t) => t.done_at).length,
    total: sorted.length,
    focusMin,
  };
}

/** Chores due today or overdue, most overdue first, plus this week's points for you and everyone else. */
export function buildChores(chores: Chore[], tally: { userId: string; points: number }[], userId: string, today: string): ChoresBlock {
  const due = sortChores(chores.filter((c) => !c.archived_at && dueIn(c, today) <= 0)).slice(0, 6);
  return {
    due: due.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, points: c.points, days: dueIn(c, today), turn: !c.assigned_to ? "none" : c.assigned_to === userId ? "you" : "them" })),
    weekYou: tally.filter((t) => t.userId === userId).reduce((n, t) => n + t.points, 0),
    weekThem: tally.filter((t) => t.userId !== userId).reduce((n, t) => n + t.points, 0),
  };
}

/** Live jars, fullest first, view-only (the widget never moves money). */
export function buildJars(jars: Jar[], entries: { jar_id: string; amount: number }[]): JarBlock[] {
  return jars
    .filter((j) => !j.archived_at)
    .map((j) => {
      const saved = balance(entries.filter((e) => e.jar_id === j.id));
      return { id: j.id, name: j.name, emoji: j.emoji, pct: jarPct(saved, Number(j.target)), saved, target: Number(j.target), currency: j.currency, shared: j.scope === "household" };
    })
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 4);
}

export function buildReading(items: LibraryItem[]): ReadingBlock[] {
  return items
    .filter((i) => i.status === "reading")
    .slice(0, 4)
    .map((i) => ({ id: i.id, title: i.title, kind: i.kind, pct: readPct(i), page: i.current_page, total: i.total_pages }));
}

const KIND_MODULE: Record<UpcomingItem["kind"], string> = { maintenance: "maintenance", document: "documents", subscription: "subscriptions", occasion: "occasions" };

/** Drops anything whose module the household has switched off. */
export function pruneExtras(e: Extras, enabled: Set<string>): Extras {
  const out: Extras = {};
  if (e.food && enabled.has("food_diary")) out.food = e.food;
  if (e.weight && enabled.has("body_recomp")) out.weight = e.weight;
  if (e.steps && enabled.has("wearables")) out.steps = e.steps;
  if (e.fitness && enabled.has("fitness")) out.fitness = e.fitness;
  if (e.cooking && (enabled.has("recipes") || enabled.has("pantry"))) {
    out.cooking = { plan: enabled.has("recipes") ? e.cooking.plan : [], expiring: enabled.has("pantry") ? e.cooking.expiring : [] };
  }
  if (e.goals && enabled.has("goals")) out.goals = e.goals;
  if (e.plan && enabled.has("goals")) out.plan = e.plan;
  if (e.chores && enabled.has("chores")) out.chores = e.chores;
  if (e.jars && enabled.has("jars")) out.jars = e.jars;
  if (e.reading && enabled.has("library")) out.reading = e.reading;
  if (e.body && enabled.has("body_recomp")) out.body = e.body;
  if (e.upcoming) {
    const kept = e.upcoming.filter((u) => enabled.has(KIND_MODULE[u.kind]));
    if (["maintenance", "documents", "subscriptions", "occasions"].some((m) => enabled.has(m))) out.upcoming = kept;
  }
  return out;
}

export { addDays, dayOfWeek };
