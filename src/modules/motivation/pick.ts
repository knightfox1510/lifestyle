/** Which line to say today, from the person's own numbers, without repeating recent ones. Pure. */
import { LINES, type Line, type Situation, type Voice } from "./lines";

export type Facts = {
  /** Whole days with nothing logged, up to yesterday. */
  quiet: number;
  doneToday: boolean;
  /** Today's planned session, if there's a plan. */
  kind: "strength" | "walk" | "rest" | "other" | null;
  title: string;
  week: { done: number; target: number };
  lift: { ex: string; kg: number; reps: number } | null;
  sleepMin: number | null;
  proteinDays: number;
  /** Weight lost since a date, when there is any. */
  weight: { kg: number; since: string } | null;
  /** Waist lost while the weight held still. */
  waistCm: number | null;
  milestone: { n: number; target: number } | null;
  steps: number | null;
};

export type Seen = { id: string; on: string };
export type Picked = { id: string; situation: Situation; text: string };

const LANG = { en: 0, hi: 1, mr: 2 } as const;
export type LineLang = keyof typeof LANG;
const inLang = (l: Line, lang: string) => l[LANG[lang as LineLang] ?? 0];

export function fill(text: string, vars: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** The moments that fit, most telling first. A quiet spell or a finished session speaks alone. */
export function moments(f: Facts): Situation[] {
  if (f.quiet >= 2 && !f.doneToday) return ["comeback"];
  if (f.doneToday) return ["done"];
  const out: Situation[] = [];
  if (f.kind === "strength" && f.week.target > 1 && f.week.target - f.week.done === 1) out.push("oneLeft");
  if (f.sleepMin !== null && f.sleepMin > 0 && f.sleepMin < 360 && f.kind !== "rest") out.push("lowSleep");
  if (f.kind === "strength" && f.lift) out.push("lift");
  if (f.waistCm !== null) out.push("waist");
  if (f.proteinDays >= 3) out.push("protein");
  if (f.weight) out.push("weight");
  if (f.milestone && f.milestone.n <= 3) out.push("milestone");
  out.push(f.kind === "strength" ? "gym" : f.kind === "walk" ? "walk" : f.kind === "rest" ? "rest" : "generic");
  if (out.at(-1) !== "generic") out.push("generic");
  return out;
}

function vars(f: Facts, sinceLabel: (d: string) => string) {
  const sleep = f.sleepMin === null ? "" : `${Math.floor(f.sleepMin / 60)}h ${String(f.sleepMin % 60).padStart(2, "0")}m`;
  return {
    title: f.title,
    week: f.week.target ? `${f.week.done}/${f.week.target}` : String(f.week.done),
    days: f.proteinDays,
    sleep,
    ex: f.lift?.ex ?? "",
    reps: f.lift?.reps ?? 0,
    cm: f.waistCm ?? 0,
    target: f.milestone?.target ?? 0,
    since: f.weight ? sinceLabel(f.weight.since) : "",
    steps: (f.steps ?? 0).toLocaleString("en-IN"),
  };
}

export function pickLine(f: Facts, o: { voice: Voice; lang: string; today: string; seen: Seen[]; title?: string; sinceLabel: (d: string) => string }): Picked {
  const fits = moments(f);
  const base = vars(o.title ? { ...f, title: o.title } : f, o.sinceLabel);
  const make = (situation: Situation, i: number): Picked => {
    // {n} and {kg} mean different things in different moments.
    const v = { ...base, n: situation === "comeback" ? f.quiet : f.milestone?.n ?? 0, kg: situation === "weight" ? f.weight?.kg ?? 0 : f.lift?.kg ?? 0 };
    return { id: `${situation}.${o.voice}.${i}`, situation, text: fill(inLang(LINES[situation][o.voice][i], o.lang), v) };
  };
  const parse = (id: string) => { const [s, voice, i] = id.split("."); return { s: s as Situation, voice: voice as Voice, i: Number(i) }; };

  // The same line all day, unless the day changed (a session done, a new voice).
  for (const x of [...o.seen].reverse()) {
    const p = parse(x.id);
    if (x.on === o.today && p.voice === o.voice && fits.includes(p.s) && LINES[p.s][p.voice][p.i]) return make(p.s, p.i);
  }

  const usedOn = new Map<string, string>();
  const momentOn = new Map<Situation, string>();
  for (const x of o.seen) {
    usedOn.set(x.id, x.on);
    momentOn.set(parse(x.id).s, x.on);
  }
  // Moments not spoken about lately go first, so it isn't the same topic day after day.
  const order = [...fits].sort((a, b) => (momentOn.get(a) ?? "").localeCompare(momentOn.get(b) ?? ""));
  const dayNo = Math.round(Date.parse(`${o.today}T00:00:00Z`) / 86_400_000);
  for (const s of order) {
    const n = LINES[s][o.voice].length;
    for (let k = 0; k < n; k++) {
      const i = (dayNo + k) % n;
      if (!usedOn.has(`${s}.${o.voice}.${i}`)) return make(s, i);
    }
  }
  // Everything has been said lately: the one said longest ago.
  const all = order.flatMap((s) => LINES[s][o.voice].map((_, i) => ({ s, i, on: usedOn.get(`${s}.${o.voice}.${i}`) ?? "" })));
  const oldest = all.sort((a, b) => a.on.localeCompare(b.on))[0];
  return make(oldest.s, oldest.i);
}

/** What to keep: the last 30 days. */
export function remember(seen: Seen[], picked: Picked, today: string, since: string): Seen[] {
  const kept = seen.filter((x) => x.on >= since && !(x.on === today && x.id === picked.id));
  return [...kept, { id: picked.id, on: today }].slice(-90);
}

/** A reminder's words: they change from one day to the next. */
export function reminderWords(key: "remindWalk" | "remindWorkout" | "remindProtein", voice: Voice, lang: string, today: string) {
  const list = LINES[key][voice];
  return inLang(list[Math.round(Date.parse(`${today}T00:00:00Z`) / 86_400_000) % list.length], lang);
}
