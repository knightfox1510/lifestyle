/**
 * The body-recomposition plan: daily targets worked out from the person's own numbers (never by the AI), with safety
 * limits, and a weekly schedule built from what they have (where they train, equipment, days, minutes, activities
 * they enjoy, things to work around). Pure; unit-tested.
 */
import { CORE_LIBRARY, type Equipment, type Exercise } from "@/modules/fitness/library";

export type Goal = "lose" | "gain" | "recomp";
export type Where = "gym" | "home" | "outdoors" | "classes";
export type Limit = "knee" | "back" | "shoulder" | "wrist";
export const ACTIVITIES = ["walking", "running", "cycling", "swimming", "badminton", "cricket", "football", "tennis", "yoga", "dance"] as const;
export type Activity = (typeof ACTIVITIES)[number];

export type Setup = {
  goal: Goal;
  /** kg a week: 0.25, 0.5 or 0.75 (gain is always gentle). */
  pace: number;
  where: Where[];
  /** At home: what's there (a gym has everything). */
  equipment: Equipment[];
  days: number; // strength sessions a week, 2–6
  /** Which weekdays to train (Monday = 0); when set, its length is the number of days. */
  trainDays?: number[];
  /** Days the gym is closed: no gym session lands on them. */
  closedDays?: number[];
  /** Weekdays with no non-veg (meat, fish or eggs); Monday = 0. */
  vegDays?: number[];
  /** Fasting (vrat) weekdays: meals without grains or pulses. */
  fastDays?: number[];
  /** Weekdays you usually have a drink, and how many. */
  drinkDays?: number[];
  drinks?: number;
  /** Usual wake and bed times, and gym opening hours ("HH:MM"), for the day's schedule. */
  wakeAt?: string;
  bedAt?: string;
  gymOpen?: string;
  gymClose?: string;
  /** Set on the workout screen: exercises that hurt (never suggested), a note per exercise, and your gym's weights. */
  hurts?: string[];
  exerciseNotes?: Record<string, string>;
  gym?: { barKg: number; plateKg: number; dumbbellKg: number };
  /** Your cardio routines (see modules/fitness/circuit). */
  /** No step walks are suggested before this minute on this day: taken or skipped. */
  walkQuiet?: { date: string; until: number };
  routines?: import("@/modules/fitness/circuit").Routine[];
  /** When you like to train. */
  time?: "morning" | "lunch" | "evening" | "any";
  minutes: number; // per session, 20–90
  activities: Activity[];
  limits: Limit[];
  /** Anything else, in their words (never used for numbers). */
  notes?: string;
  /** Food: diet and the cuisines they cook (from Food's settings when set). */
  diet?: import("./meals").Diet;
  cuisines?: import("./meals").Cuisine[];
};

export type Person = {
  sex: "female" | "male" | "other" | null;
  age: number | null;
  heightCm: number | null;
  weightKg: number;
  targetKg: number | null;
  /** Average daily steps over the last weeks, when known. */
  avgSteps: number | null;
};

export type Targets = {
  bmr: number; maintenance: number; kcal: number; floor: number; protein: number; steps: number; startSteps: number;
  burn: number; waterMl: number; sleepH: number;
  /** What the plan actually aims for each week (may be slower than asked, to stay above the floor or under 1%). */
  paceKg: number; weeks: number; blockTargetKg: number;
  notes: string[];
};

const round = (n: number, to: number) => Math.round(n / to) * to;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Mifflin–St Jeor; "other" or unknown sex: the average of both. Missing age/height: typical adult values. */
export function bmrOf(p: Person): number {
  const age = p.age ?? 35;
  const h = p.heightCm ?? (p.sex === "female" ? 158 : 170);
  const base = 10 * p.weightKg + 6.25 * h - 5 * age;
  return Math.round(p.sex === "male" ? base + 5 : p.sex === "female" ? base - 161 : base - 78);
}

/** kcal a step for this weight (about 0.04 at 70 kg). */
const perStep = (kg: number) => 0.00057 * kg;
/** kcal a minute of strength training (~5 METs) or a sport/brisk activity (~6 METs). */
const perMin = (kg: number, met: number) => (met * 3.5 * kg) / 200;

export function planTargets(p: Person, s: Setup): Targets {
  const notes: string[] = [];
  const bmr = bmrOf(p);
  const startSteps = clamp(round(p.avgSteps ?? 5000, 100), 1000, 30000);
  const steps = clamp(Math.max(7000, round(startSteps + 3000, 500)), startSteps, 12000);
  // Exercise a week: strength sessions plus about one enjoyed activity session per activity (max 2) of 45 min.
  const strengthKcal = s.days * s.minutes * perMin(p.weightKg, 5);
  const activityKcal = Math.min(2, s.activities.filter((a) => a !== "walking").length) * 45 * perMin(p.weightKg, 6);
  const exerciseDay = (strengthKcal + activityKcal) / 7;
  // Maintenance on today's steps (the plan's extra steps are a buffer, not counted twice).
  const maintenance = round(bmr * 1.2 + startSteps * perStep(p.weightKg) + exerciseDay, 50);
  const floor = Math.max(round(bmr, 50), p.sex === "male" ? 1500 : p.sex === "female" ? 1200 : 1350);

  let pace = s.goal === "gain" ? 0.25 : s.goal === "recomp" ? Math.min(s.pace, 0.25) : s.pace;
  const maxPace = Math.round(p.weightKg * 0.01 * 100) / 100;
  if (s.goal === "lose" && pace > maxPace) { pace = maxPace; notes.push(`Pace capped at ${maxPace} kg a week (1% of your weight).`); }
  const gap = Math.round((pace * 7700) / 7);
  let kcal = round(s.goal === "gain" ? maintenance + gap : maintenance - gap, 50);
  if (s.goal !== "gain" && kcal < floor) {
    kcal = floor;
    pace = Math.max(0, Math.round((((maintenance - floor) * 7) / 7700) * 100) / 100);
    notes.push(`Calories kept at ${floor} kcal, the least that's safe for you; the plan goes a little slower (${pace} kg a week) and leans on steps.`);
  }
  // Protein: 1.8 g per kg, of the midpoint between now and the goal when losing a lot.
  const refKg = p.targetKg && s.goal !== "gain" ? (p.weightKg + Math.max(p.targetKg, p.weightKg * 0.75)) / 2 : p.weightKg;
  const protein = clamp(round(refKg * 1.8, 5), 60, 220);
  const burn = round(exerciseDay + Math.max(0, steps - 3000) * perStep(p.weightKg), 50);
  const waterMl = clamp(round(p.weightKg * 35, 100), 2000, 4000);

  const toGo = p.targetKg != null ? Math.abs(p.weightKg - p.targetKg) : null;
  const weeks = pace > 0 ? clamp(toGo != null ? Math.ceil(toGo / pace) : 12, 4, 12) : 12;
  const dir = s.goal === "gain" ? 1 : -1;
  const blockTargetKg = Math.round((p.weightKg + dir * pace * weeks) * 10) / 10;
  return { bmr, maintenance, kcal, floor, protein, steps, startSteps, burn, waterMl, sleepH: 7, paceKg: pace, weeks, blockTargetKg, notes };
}

/** The steps target for a week of the plan (week 1 = the first): up by 800 a week from today's average. */
export const stepsForWeek = (t: Pick<Targets, "steps" | "startSteps">, week: number) => Math.min(t.steps, round(t.startSteps + 800 * Math.max(0, week - 1) + 500, 100));

// ---------------------------------------------------------------- the week --

export type SessionKind = "upper" | "lower" | "full" | "push" | "pull" | "legs";
export type PlanDay = {
  dow: number; // 0 = Monday
  kind: "strength" | "activity" | "walk" | "rest";
  title: string;
  minutes: number;
  session?: SessionKind;
  activity?: Activity;
  exercises?: { id: string; name: string; sets: number; reps: string }[];
  /** You changed this day's exercises yourself. */
  edited?: boolean;
  /** Cardio routines on this weekday (ids in the setup's routines). */
  circuits?: string[];
  /** Chosen for one date: a cardio routine in place of the session. */
  cardioOnly?: boolean;
};

const SPLIT: Record<number, { days: number[]; kinds: SessionKind[] }> = {
  2: { days: [0, 3], kinds: ["full", "full"] },
  3: { days: [0, 2, 4], kinds: ["full", "full", "full"] },
  4: { days: [0, 1, 3, 4], kinds: ["upper", "lower", "upper", "lower"] },
  5: { days: [0, 1, 2, 4, 5], kinds: ["upper", "lower", "full", "upper", "lower"] },
  6: { days: [0, 1, 2, 3, 4, 5], kinds: ["push", "pull", "legs", "push", "pull", "legs"] },
};
const SESSION_TITLE: Record<SessionKind, string> = { upper: "Upper body", lower: "Lower body", full: "Full body", push: "Push (chest, shoulders, triceps)", pull: "Pull (back, biceps)", legs: "Legs" };

/** Families to try for each slot of a session, best first. */
const SLOTS: Record<SessionKind, string[][]> = {
  upper: [["bench", "pushup", "incline"], ["row", "cable_row", "pullup"], ["ohp", "pushup"], ["pulldown", "pullup", "row"], ["curl", "hammer"], ["triceps_ext", "pushdown", "dip"]],
  lower: [["squat", "goblet", "leg_press", "split_squat"], ["rdl", "deadlift", "hip_thrust", "bridge"], ["lunge", "split_squat", "leg_press", "bridge"], ["leg_curl", "glute_kick", "bridge"], ["plank", "crunch", "hollow"], ["calf"]],
  full: [["goblet", "squat", "leg_press", "bridge"], ["bench", "pushup", "incline"], ["row", "cable_row", "pullup"], ["rdl", "hip_thrust", "bridge"], ["ohp", "pushup"], ["plank", "crunch"]],
  push: [["bench", "pushup"], ["ohp", "pushup"], ["incline", "pushup"], ["lateral"], ["triceps_ext", "pushdown", "dip"], ["plank"]],
  pull: [["pullup", "pulldown", "row"], ["row", "cable_row"], ["face_pull", "rear_delt"], ["curl"], ["hammer"], ["crunch", "leg_raise"]],
  legs: [["squat", "goblet", "leg_press"], ["rdl", "hip_thrust"], ["lunge", "split_squat", "leg_press"], ["leg_curl", "bridge"], ["calf"], ["plank"]],
};
/** Moves set aside for a sore part. */
const AVOID: Record<Limit, string[]> = {
  knee: ["squat", "lunge", "split_squat", "jump", "leg_ext", "goblet"],
  back: ["deadlift", "rdl", "back_ext", "clean"],
  shoulder: ["ohp", "dip", "upright_row", "lateral"],
  wrist: ["pushup", "wrist", "front_raise"],
};

/** Equipment this person can use. A gym has everything; at home, what they ticked; outdoors, the body (and a bar). */
export function availableEquipment(s: Setup): Set<Equipment> {
  const have = new Set<Equipment>(["bodyweight"]);
  if (s.where.includes("gym")) for (const e of ["barbell", "dumbbell", "kettlebell", "machine", "cable", "smith", "ez_bar", "trap_bar", "band", "bar", "bench", "mat", "cardio", "ball", "rope", "belt", "suspension"] as Equipment[]) have.add(e);
  if (s.where.includes("home")) for (const e of s.equipment) have.add(e);
  return have;
}

/** `variant` 1 (the second session of a kind in the week) takes the next choice in each slot, for variety. */
export function sessionExercises(kind: SessionKind, minutes: number, have: Set<Equipment>, limits: Limit[], variant = 0, hurts: string[] = []): PlanDay["exercises"] {
  const avoid = new Set(limits.flatMap((l) => AVOID[l]));
  const count = minutes <= 20 ? 3 : minutes <= 30 ? 4 : minutes <= 45 ? 5 : 6;
  const used = new Set<string>();
  const out: NonNullable<PlanDay["exercises"]> = [];
  // Machines and barbells first at a gym (easier to load), dumbbells/bands/bodyweight at home.
  const rank = (e: Exercise) => (have.has("barbell") ? ["barbell", "dumbbell", "machine", "cable", "bodyweight"] : ["dumbbell", "kettlebell", "band", "bodyweight", "bar"]).indexOf(e.equipment) >>> 0;
  for (const families of SLOTS[kind]) {
    if (out.length >= count) break;
    const options = families
      .filter((f) => !avoid.has(f))
      .flatMap((f) => CORE_LIBRARY.filter((e) => e.family === f && e.unit === "reps" && have.has(e.equipment) && !used.has(e.id) && !hurts.includes(e.id)).sort((a, b) => rank(a) - rank(b)));
    const pick = options[Math.min(variant, options.length - 1)];
    if (!pick) continue;
    used.add(pick.id);
    const core = ["plank", "crunch", "hollow", "leg_raise"].includes(pick.family);
    const small = ["curl", "hammer", "triceps_ext", "pushdown", "lateral", "calf", "face_pull", "rear_delt"].includes(pick.family);
    out.push({ id: pick.id, name: pick.name, sets: 3, reps: core ? (pick.family === "plank" ? "30–45 s" : "12–15") : small ? "10–15" : "8–12" });
  }
  return out;
}

/** What you chose to do on one date instead of the week's plan. */
export type DaySwap = { type: "session"; session: SessionKind } | { type: "own" } | { type: "cardio" } | { type: "walk" } | { type: "rest" };

/** The day as chosen: only that date changes, the week stays. */
export function swapDay(day: PlanDay, swap: DaySwap, s: Setup): PlanDay {
  const base = { dow: day.dow, circuits: day.circuits };
  const minutes = s.minutes || 45;
  switch (swap.type) {
    case "session":
      return { ...base, kind: "strength", title: s.where.includes("gym") ? `Gym · ${SESSION_TITLE[swap.session]}` : `${SESSION_TITLE[swap.session]} at home`, minutes, session: swap.session, exercises: sessionExercises(swap.session, minutes, availableEquipment(s), s.limits, 0, s.hurts) };
    case "own":
      return { ...base, kind: "strength", title: "Own workout", minutes, exercises: [] };
    case "cardio":
      return { ...base, kind: "activity", title: "Cardio routine", minutes: 30, cardioOnly: true };
    case "walk":
      return { ...base, kind: "walk", title: "Brisk walk", minutes: 30 };
    case "rest":
      return { ...base, kind: "rest", title: "Rest", minutes: 0 };
  }
}

const ACTIVITY_TITLE: Record<Activity, string> = { walking: "Brisk walk", running: "Easy run", cycling: "Cycle ride", swimming: "Swim", badminton: "Badminton", cricket: "Cricket", football: "Football", tennis: "Tennis", yoga: "Yoga", dance: "Dance" };

/** A week: strength days spread out, enjoyed activities on free days (weekend first), walks elsewhere, one rest day. */
/**
 * The weekdays strength sessions land on: the ones you picked; else the usual split, with any day the gym is closed
 * moved to the nearest open day not already used.
 */
export function strengthDays(s: Setup): number[] {
  const closed = new Set(s.where.includes("gym") && !s.where.includes("home") ? s.closedDays ?? [] : []);
  const picked = [...new Set((s.trainDays ?? []).filter((d) => d >= 0 && d <= 6 && !closed.has(d)))].sort();
  if (picked.length >= 2) return picked.slice(0, 6);
  const base = SPLIT[clamp(Math.round(s.days), 2, 6)].days;
  const out: number[] = [];
  for (const d of base) {
    if (!closed.has(d) && !out.includes(d)) { out.push(d); continue; }
    const alt = [1, -1, 2, -2, 3, -3].map((k) => (d + k + 7) % 7).find((x) => !closed.has(x) && !out.includes(x) && !base.includes(x));
    if (alt !== undefined) out.push(alt);
  }
  return out.sort();
}

export function planWeek(s: Setup): PlanDay[] {
  const chosen = strengthDays(s);
  const days = clamp(chosen.length, 2, 6);
  const split = { days: chosen, kinds: SPLIT[days].kinds };
  const have = availableEquipment(s);
  const week: PlanDay[] = Array.from({ length: 7 }, (_, dow) => ({ dow, kind: "walk", title: "Brisk walk", minutes: 30 }));
  split.days.forEach((dow, i) => {
    const session = split.kinds[i];
    const variant = split.kinds.slice(0, i).filter((k) => k === session).length % 2;
    week[dow] = { dow, kind: "strength", title: s.where.includes("gym") ? `Gym · ${SESSION_TITLE[session]}` : `${SESSION_TITLE[session]} at home`, minutes: s.minutes, session, exercises: sessionExercises(session, s.minutes, have, s.limits, variant, s.hurts) };
  });
  let free = [5, 6, 2, 3, 1, 4, 0].filter((d) => week[d].kind === "walk");
  // One proper rest day (Sunday when it's free, else the last free day), so the body recovers.
  const rest = free.includes(6) ? 6 : free.at(-1);
  if (rest !== undefined) { week[rest] = { dow: rest, kind: "rest", title: "Rest", minutes: 0 }; free = free.filter((d) => d !== rest); }
  const enjoyed = s.activities.filter((a) => a !== "walking").slice(0, 2);
  enjoyed.forEach((a, i) => {
    const d = free[i];
    if (d !== undefined) week[d] = { dow: d, kind: "activity", title: ACTIVITY_TITLE[a], minutes: a === "yoga" ? 30 : 45, activity: a };
  });
  return week;
}

// ---------------------------------------------------------------- real-life days --

/** A day that isn't like the plan: how today's targets change, and what to do. Undone tomorrow. */
export const DAY_MODES = ["eating_out", "drinks", "missed_workout", "travel", "unwell", "easy", "party", "short_on_time", "period"] as const;
export type DayMode = (typeof DAY_MODES)[number];
export const MODE_LABEL: Record<DayMode, string> = {
  eating_out: "Eating out",
  drinks: "Drinks tonight",
  missed_workout: "Missed my workout",
  travel: "Travelling",
  unwell: "Unwell",
  easy: "Taking it easy",
  party: "Party or festival",
  short_on_time: "Short on time",
  period: "On my period",
};

export type DayPlan = { kcal: number; protein: number; steps: number; workout: PlanDay; tips: string[] };

/** Today's plan with a mode applied. Calories never go below the floor; being unwell means rest and maintenance. */
export function dayWithMode(t: Targets, day: PlanDay, mode: DayMode | null, week = 1, avoid: { limits?: Limit[]; hurts?: string[] } = {}): DayPlan {
  const steps = stepsForWeek(t, week);
  const base: DayPlan = { kcal: t.kcal, protein: t.protein, steps, workout: day, tips: [] };
  switch (mode) {
    case "eating_out":
      return { ...base, tips: ["Keep breakfast and lunch light and high in protein (eggs, paneer, curd, dal) to leave room.", "At the restaurant: a tandoori or grilled starter, one main, rotis over naan, skip the second drink.", "A 20-minute walk after dinner helps. Back to normal tomorrow."] };
    case "missed_workout":
      return { ...base, steps: steps + 2000, workout: day.kind === "strength" ? { ...day, title: `${day.title} (moved to tomorrow)` } : day, tips: ["The session moves to tomorrow; the rest of the week shifts by a day.", "Add 2,000 steps today instead. Calories stay the same."] };
    case "travel":
      return { ...base, workout: { dow: day.dow, kind: "strength", title: "Hotel room, 20 minutes", minutes: 20, session: "full", exercises: sessionExercises("full", 20, new Set(["bodyweight"]), avoid.limits ?? [], 0, avoid.hurts) }, tips: ["Pick the protein first at every meal (eggs, dal, curd, grilled anything).", "Walk where you can: stations, airports and sightseeing count.", "Carry roasted chana or a protein bar for the gaps."] };
    case "unwell":
      return { kcal: Math.max(t.maintenance - 200, t.floor), protein: t.protein, steps: 0, workout: { dow: day.dow, kind: "rest", title: "Rest", minutes: 0 }, tips: ["No workout, no step goal. Eat to appetite, near maintenance, and drink plenty.", "Resume when you're feeling better: the plan picks up where it left off."] };
    case "easy":
      // Low readiness (poor sleep, HRV down, resting heart rate up): keep moving, skip the hard session.
      return { ...base, workout: day.kind === "rest" || day.kind === "walk" ? day : { dow: day.dow, kind: "walk", title: "Easy day: a walk, yoga or mobility", minutes: 30 }, tips: ["Your body hasn't recovered yet, so swap the hard session for an easy walk, yoga or mobility.", "Steps and food stay the same. Get to bed a little earlier tonight.", "The session comes back next time it's on the plan."] };
    case "drinks":
      // The calories for the drinks come out of the meals (see dayMeals); protein, steps and the session stay.
      return { ...base, tips: ["Eat dinner before or with the drinks, and have a glass of water between each one.", "Pick spirits with soda or diet mixers, or a light beer; skip the fried snacks with them.", "A 15-minute walk after dinner. No hard session tomorrow morning: sleep is worse after drinking."] };
    case "party":
      return { ...base, kcal: t.kcal + 400, tips: ["Today allows about 400 kcal more. Enjoy it.", "Eat a protein-rich snack before you go, so you arrive less hungry.", "Back to the usual tomorrow. One day doesn't undo a week."] };
    case "short_on_time":
      return { ...base, workout: day.kind === "strength" ? { ...day, title: `${day.title} · 20-minute version`, minutes: 20, exercises: day.exercises?.slice(0, 3) } : { ...day, minutes: Math.min(day.minutes, 20) }, tips: ["Three main moves, 3 sets each, short rests. Something beats nothing."] };
    case "period":
      return { ...base, kcal: t.kcal + 100, workout: day.kind === "strength" ? { ...day, title: `${day.title} (go lighter)` } : day, tips: ["Train lighter or swap to a walk or yoga if you need to.", "Water weight can rise for a few days; the check-in allows for it."] };
    default:
      return base;
  }
}
