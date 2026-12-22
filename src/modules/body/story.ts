/** "Play my month": the monthly recap as a few full-screen cards. Pure: picks which cards have something to say. */
import { MUSCLES, setsByMuscle, type Muscle, type StrengthSet } from "./muscles";
import type { MonthRecap, recapHeadline } from "./monthly";
import type { PrEvent } from "./records";

export type Slide =
  | { kind: "intro"; headline: Headline }
  | { kind: "weight"; start: number; end: number; change: number; lean: number | null; waist: number | null; points: number[] }
  | { kind: "lifting"; days: number; sets: number; tonnes: number; top: Muscle | null; topSets: number }
  | { kind: "records"; count: number; best: { exercise: string; e1rm: number; gain: number } | null }
  | { kind: "protein"; loggedDays: number; avgProtein: number; hitDays: number | null; target: number | null }
  | { kind: "photos" }
  | { kind: "next"; light: Muscle[]; proteinShort: boolean };

type Headline = ReturnType<typeof recapHeadline>;
const BIG: Muscle[] = ["chest", "lats", "upper_back", "shoulders", "quads", "hamstrings", "glutes"];

export function storySlides(o: {
  recap: MonthRecap;
  headline: Headline;
  weights: number[];
  sets: StrengthSet[];
  records: PrEvent[];
  protein: { perDay: number[]; target: number | null } | null;
  photos: boolean;
}): Slide[] {
  const { recap: r } = o;
  const out: Slide[] = [{ kind: "intro", headline: o.headline }];
  if (r.weight) out.push({ kind: "weight", ...r.weight, lean: r.lean?.change ?? null, waist: r.waist?.change ?? null, points: o.weights });
  const month = r.month;
  const sets = o.sets.filter((s) => s.performed_on.slice(0, 7) === month);
  const by = setsByMuscle(sets, `${month}-01`);
  const top = sets.length ? MUSCLES.reduce((a, m) => (by[m] > by[a] ? m : a), MUSCLES[0]) : null;
  if (sets.length) {
    const kg = sets.reduce((a, s) => a + Number(s.weight_kg ?? 0) * s.reps, 0);
    out.push({ kind: "lifting", days: r.liftDays, sets: sets.length, tonnes: Math.round(kg / 100) / 10, top, topSets: top ? Math.round(by[top]) : 0 });
  }
  const recs = o.records.filter((e) => e.date.slice(0, 7) === month);
  if (recs.length) {
    const best = [...recs].sort((a, b) => b.e1rm - b.previous - (a.e1rm - a.previous))[0];
    out.push({ kind: "records", count: recs.length, best: { exercise: best.exercise, e1rm: best.e1rm, gain: Math.round((best.e1rm - best.previous) * 10) / 10 } });
  }
  let proteinShort = false;
  if (o.protein && o.protein.perDay.length) {
    const days = o.protein.perDay;
    const hit = o.protein.target ? days.filter((p) => p >= o.protein!.target!).length : null;
    proteinShort = hit !== null && hit < days.length / 2;
    out.push({ kind: "protein", loggedDays: days.length, avgProtein: Math.round(days.reduce((a, b) => a + b, 0) / days.length), hitDays: hit, target: o.protein.target });
  }
  if (o.photos) out.push({ kind: "photos" });
  // Next month: the big muscles that got under 4 hard sets a week (about 16 a month), if you lifted at all.
  const weeks = Math.max(1, new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate() / 7);
  const light = sets.length ? BIG.filter((m) => by[m] / weeks < 4).slice(0, 3) : [];
  out.push({ kind: "next", light, proteinShort });
  return out;
}
