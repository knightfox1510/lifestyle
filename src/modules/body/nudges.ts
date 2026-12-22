/** Body-habit reminders: pure decisions, so they can be tested. The caller loads the data and sends. */
type T = (key: string, vars?: Record<string, string | number>) => string;
export type Nudge = { title: string; body: string; url: string };

const day = (d: string) => Date.parse(`${d}T12:00:00Z`) / 864e5;

/** Weigh in on Mondays and Thursdays when the last weigh-in is 3 or more days old. Only once you've weighed in at least once. */
export function weighInNudge(o: { today: string; weekday: number; lastWeighIn: string | null }, t: T): Nudge | null {
  if (!o.lastWeighIn || (o.weekday !== 1 && o.weekday !== 4)) return null;
  const since = day(o.today) - day(o.lastWeighIn);
  if (since < 3) return null;
  return { title: `⚖️ ${t("Time to weigh in")}`, body: t("Same time, same scale: {n} days since the last one.", { n: Math.round(since) }), url: "/body" };
}

/** A progress photo on the 1st of the month (and a second try on the 3rd) when none has been taken this month. */
export function photoNudge(o: { today: string; photosThisMonth: number; everTaken: boolean }, t: T): Nudge | null {
  const dom = Number(o.today.slice(8, 10));
  if (o.photosThisMonth > 0 || (dom !== 1 && dom !== 3)) return null;
  return { title: `📸 ${t("Monthly progress photo")}`, body: o.everTaken ? t("Same spot, same light: front, side and back. Only you can see them.") : t("Start your before photo: front, side and back. Only you can see them."), url: "/body/photos" };
}

/** In the evening, when food is logged but protein is under 70% of target. */
export function proteinNudge(o: { protein: number; goal: number | null; mealsLogged: number }, t: T): Nudge | null {
  if (!o.goal || o.mealsLogged === 0 || o.protein >= o.goal * 0.7) return null;
  const left = Math.round(o.goal - o.protein);
  return { title: `🥚 ${t("{n} g protein to go", { n: left })}`, body: t("Dinner is the chance: dal, paneer, eggs, chicken or curd get you there."), url: "/food" };
}
