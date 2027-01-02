/**
 * Today, scheduled around your meetings: when to eat, walk, train and go to bed so the plan's targets fit the
 * day you actually have. Pure: callers pass the busy blocks (minutes from midnight), what's done and the plan.
 * Nothing here contains a meeting title.
 */
import type { Block } from "@/modules/calendar/day";

export type SlotKind = "breakfast" | "lunch" | "snack" | "dinner" | "walk" | "workout" | "steps" | "bed" | "meeting" | "logged";
export type ScheduleItem = {
  kind: SlotKind;
  /** Minutes from midnight. */
  at: number;
  minutes: number;
  /** Text keys (translated where shown) and their values. */
  title: string;
  vars?: Record<string, string | number>;
  /** Why this time: "between meetings", "after your {at} meeting ends", "{h} h before bed". */
  why: string | null;
  whyVars?: Record<string, string | number>;
  /** Already done today (logged), so it is shown as done at the time it happened. */
  done?: boolean;
  /** A logged workout, which can be edited. */
  workout?: boolean;
  /** A meal whose usual time has passed without being logged: still shown. */
  late?: boolean;
};

export type ScheduleInput = {
  busy: Block[];
  /** Minutes from midnight right now. */
  now: number;
  wake?: number;
  bed?: number;
  time?: "morning" | "lunch" | "evening" | "any";
  /** Today's session, if any. Gym sessions add 20 minutes to get there and back. */
  workout?: { title: string; minutes: number; gym: boolean; /** A walk day: it counts toward the steps. */ walk?: boolean } | null;
  /** Timed meetings (minutes from midnight), shown in the day at their own times. */
  meetings?: Block[];
  /** Gym opening hours (minutes); a gym session is kept inside them. */
  gymHours?: { open: number; close: number } | null;
  stepsTarget?: number | null;
  stepsNow?: number | null;
  /** Meals already logged today, with when. */
  eaten?: Partial<Record<"breakfast" | "lunch" | "snack" | "dinner", number>>;
  /** A workout already done today. */
  trained?: boolean;
  /** No step walks before this time: the last one was taken or skipped. */
  walksFrom?: number;
  /** Other things done today (a nap, a weigh-in), shown at their own times. */
  logged?: { at: number; title: string; vars?: Record<string, string | number>; workout?: boolean }[];
};

const MEAL: Record<"breakfast" | "lunch" | "snack" | "dinner", { ideal: number; from: number; to: number; minutes: number; title: string }> = {
  breakfast: { ideal: 8 * 60 + 30, from: 7 * 60, to: 10 * 60 + 30, minutes: 20, title: "Breakfast" },
  lunch: { ideal: 13 * 60, from: 12 * 60, to: 15 * 60, minutes: 30, title: "Lunch" },
  snack: { ideal: 17 * 60, from: 16 * 60, to: 18 * 60 + 30, minutes: 15, title: "Snack" },
  dinner: { ideal: 20 * 60, from: 19 * 60, to: 22 * 60, minutes: 30, title: "Dinner" },
};
/** A meal you haven't logged stays "next" until it's time for the one after it; dinner stays for the rest of the day. */
export function mealOver(slot: keyof typeof MEAL, now: number): boolean {
  const after = { breakfast: MEAL.lunch, lunch: MEAL.snack, snack: MEAL.dinner, dinner: null }[slot];
  return after !== null && now >= after.ideal;
}
const WINDOWS = { morning: [6 * 60, 10 * 60], lunch: [11 * 60 + 30, 14 * 60 + 30], evening: [17 * 60, 21 * 60 + 30], any: [6 * 60, 21 * 60 + 30] } as const;
const STEPS_PER_MIN = 100;

/** Free gaps (at least `min` minutes) between `from` and `to`, leaving a few minutes after each meeting. */
function gaps(busy: Block[], from: number, to: number, min: number): Block[] {
  const out: Block[] = [];
  let cursor = from;
  for (const b of busy) {
    if (b.end <= from) continue;
    if (b.start >= to) break;
    if (b.start - cursor >= min) out.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end + 5);
  }
  if (to - cursor >= min) out.push({ start: cursor, end: to });
  return out;
}

const isBusy = (busy: Block[], start: number, minutes: number) => busy.some((b) => b.start < start + minutes && b.end > start);

/** The free start nearest the ideal time inside [from, to], on 5-minute steps; null when the window is full. */
function nearestFree(busy: Block[], taken: Block[], ideal: number, from: number, to: number, minutes: number): number | null {
  const all = [...busy, ...taken];
  for (let d = 0; d <= Math.max(ideal - from, to - ideal); d += 5) {
    for (const t of d ? [ideal + d, ideal - d] : [ideal]) {
      if (t >= from && t + minutes <= to && !isBusy(all, t, minutes)) return t;
    }
  }
  return null;
}

/** The meeting that ends right before `at` (within 15 minutes), for "after your call". */
const endsBefore = (busy: Block[], at: number) => busy.find((b) => b.end <= at && at - b.end <= 15);

export function clock(m: number) {
  const h = Math.floor(m / 60) % 24;
  const mm = m % 60;
  return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

/**
 * The day's plan. Items already past are dropped unless done (so the list is what's left, plus what's done at the
 * time it happened). Meals go to the free time nearest their usual time; the session to a free slot in the time
 * you like to train (and inside gym hours); walks after meals and in the longest free gap to reach the step goal;
 * dinner about 2½ hours before bed.
 */
export function daySchedule(o: ScheduleInput): ScheduleItem[] {
  const wake = o.wake ?? 7 * 60;
  // A bedtime after midnight is the end of this day, not early this morning.
  const bed = (o.bed ?? 23 * 60) <= wake ? (o.bed ?? 23 * 60) + 1440 : (o.bed ?? 23 * 60);
  const busy = [...o.busy].sort((a, b) => a.start - b.start);
  const taken: Block[] = [];
  const out: ScheduleItem[] = [];
  const book = (start: number, minutes: number) => taken.push({ start, end: start + minutes });

  // The session first: it needs the biggest block.
  if (o.workout && !o.trained) {
    const need = o.workout.minutes + (o.workout.gym ? 20 : 0);
    let [from, to] = WINDOWS[o.time ?? "any"];
    if (o.workout.gym && o.gymHours) { from = Math.max(from, o.gymHours.open); to = Math.min(to, o.gymHours.close); }
    from = Math.max(from, o.now, wake);
    const passed = from + need > to;
    const pick = (f: number, t: number) => gaps(busy, f, t, need).map((g) => g.start)[0] ?? null;
    let at = pick(from, to);
    let why: string | null = null;
    if (at === null && o.time && o.time !== "any") {
      // Nothing free in the time you like: the first free slot in the rest of the day.
      const anyFrom = Math.max(WINDOWS.any[0], o.now, wake, o.workout.gym && o.gymHours ? o.gymHours.open : 0);
      const anyTo = Math.min(WINDOWS.any[1], o.workout.gym && o.gymHours ? o.gymHours.close : 1440);
      at = pick(anyFrom, anyTo);
      if (at !== null) why = passed ? "your usual time has passed" : "your usual time is full of meetings";
    }
    if (at !== null) {
      const after = endsBefore(busy, at);
      why ??= after ? "after your {at} meeting ends" : busy.some((b) => b.start >= at! + need && b.start - (at! + need) <= 30) ? "free before your next meeting" : null;
      out.push({ kind: o.workout.walk ? "walk" : "workout", at, minutes: need, title: o.workout.title, why, whyVars: after ? { at: clock(after.end) } : undefined });
      book(at, need);
    }
  }

  // Meals at the free time nearest the usual one. Dinner moves earlier when bed is early.
  for (const slot of ["breakfast", "lunch", "snack", "dinner"] as const) {
    const m = MEAL[slot];
    const done = o.eaten?.[slot];
    if (done !== undefined) { out.push({ kind: slot, at: done, minutes: m.minutes, title: m.title, why: null, done: true }); continue; }
    let ideal = m.ideal;
    let to = m.to;
    if (slot === "dinner") { ideal = Math.min(m.ideal, bed - 150); to = Math.min(m.to, bed - 90); }
    if (slot === "breakfast") ideal = Math.max(ideal, wake + 45);
    const from = Math.max(m.from, o.now);
    if (from + m.minutes > to) {
      // Its time has passed. Unless the next meal is due, it stays in the day as not logged.
      if (!mealOver(slot, o.now)) out.push({ kind: slot, at: Math.min(ideal, to - m.minutes), minutes: m.minutes, title: m.title, why: "not logged yet", late: true });
      continue;
    }
    const at = nearestFree(busy, taken, Math.max(ideal, from), from, to, m.minutes);
    if (at === null) {
      out.push({ kind: slot, at: Math.max(ideal, from), minutes: m.minutes, title: m.title, why: "no gap, so something quick between meetings" });
      continue;
    }
    const after = endsBefore(busy, at);
    const why = slot === "dinner" ? "{h} h before bed" : after ? "between meetings" : null;
    out.push({ kind: slot, at, minutes: m.minutes, title: m.title, why, whyVars: slot === "dinner" ? { h: Math.round(((bed - at) / 60) * 2) / 2 } : undefined });
    book(at, m.minutes);
  }

  // Walks to reach the step goal: a short one after each main meal, the rest in free time through the day.
  // A walk the plan already has for today counts toward the goal.
  const planned = o.workout?.walk && !o.trained ? o.workout.minutes * STEPS_PER_MIN : 0;
  const stepsLeft = Math.max(0, (o.stepsTarget ?? 0) - (o.stepsNow ?? 0));
  let left = stepsLeft - planned;
  const lastStart = Math.min(bed - 45, 22 * 60);
  const walk = (at: number, mins: number, why: string) => {
    // Already walked or skipped that one.
    if (at < (o.walksFrom ?? 0)) return;
    out.push({ kind: "walk", at, minutes: mins, title: "Walk {n} min", vars: { n: mins }, why, whyVars: { s: (mins * STEPS_PER_MIN).toLocaleString("en-IN") } });
    book(at, mins);
    left -= mins * STEPS_PER_MIN;
  };
  const lengthFor = (cap: number) => Math.max(5, Math.min(cap, Math.ceil(left / STEPS_PER_MIN / 5) * 5));
  const AFTER = { breakfast: "after breakfast, about {s} steps", lunch: "after lunch, about {s} steps", dinner: "after dinner, about {s} steps" } as const;
  for (const slot of ["lunch", "dinner", "breakfast"] as const) {
    const meal = out.find((x) => x.kind === slot && !x.late);
    if (!meal || left <= 300) continue;
    const start = meal.at + meal.minutes;
    const mins = lengthFor(15);
    if (start >= o.now && start <= lastStart && !isBusy([...busy, ...taken], start, mins)) walk(start, mins, AFTER[slot]);
  }
  // What's still left, in up to three more walks: early evening, mid-morning, mid-afternoon.
  for (const ideal of [18 * 60 + 30, 11 * 60, 16 * 60]) {
    if (left <= 300) break;
    const mins = lengthFor(30);
    const from = Math.max(o.now, wake);
    const at = from + mins <= lastStart ? nearestFree(busy, taken, Math.max(ideal, from), from, lastStart, mins) : null;
    if (at !== null) walk(at, mins, "about {s} steps");
  }
  if (o.stepsTarget && stepsLeft > 300) {
    // The goal by the end of the last walk (on the half hour), not before a walk that's part of it.
    const lastWalk = Math.max(0, ...out.filter((x) => x.kind === "walk").map((x) => x.at + x.minutes));
    const by = Math.min(bed - 30, Math.ceil(Math.max(20 * 60, lastWalk) / 30) * 30);
    out.push({ kind: "steps", at: by, minutes: 0, title: "{n} steps by {at}", vars: { n: o.stepsTarget.toLocaleString("en-IN"), at: clock(by) }, why: "{n} to go", whyVars: { n: stepsLeft.toLocaleString("en-IN") } });
  }

  // What's already done stays in the day, at the time it happened.
  // Logged workouts show at their own times; this covers lifting with no finished session.
  if (o.workout && o.trained && !o.logged?.some((l) => l.workout)) out.push({ kind: "workout", at: Math.max(0, o.now - 1), minutes: 0, title: "{session} done", vars: { session: o.workout.title }, why: null, done: true });
  for (const l of o.logged ?? []) out.push({ kind: "logged", at: l.at, minutes: 0, title: l.title, vars: l.vars, why: null, done: true, workout: l.workout });

  // Your meetings, at their own times (never their titles).
  // Several at exactly the same time (the same call in two calendars) are one line.
  const slots = new Map<string, { m: Block; n: number }>();
  for (const m of o.meetings ?? []) { const k = `${m.start}-${m.end}`; slots.set(k, { m, n: (slots.get(k)?.n ?? 0) + 1 }); }
  for (const { m, n } of slots.values()) out.push({ kind: "meeting", at: m.start, minutes: m.end - m.start, title: n > 1 ? "{n} meetings" : "Meeting", vars: n > 1 ? { n } : undefined, why: "until {at}", whyVars: { at: clock(m.end) } });

  out.push({ kind: "bed", at: bed, minutes: 0, title: "Bed by {at}", vars: { at: clock(bed) }, why: "for 7 hours or more" });
  return out.filter((x) => x.done || x.late || x.at + x.minutes >= o.now || x.kind === "bed").sort((a, b) => a.at - b.at);
}

/** An item's text with its values filled in (for tests and plain text; screens translate the key first). */
export const fill = (key: string, vars?: Record<string, string | number>) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? ""));
