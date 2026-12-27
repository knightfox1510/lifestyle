/** "Next up" on the Body screen: the one thing that moves today most, then a couple after it. Pure. */

export type NextUpInput = {
  /** Local time as hours (14.5 = 2:30 pm). */
  hour: number;
  readiness: number | null;
  /** The plan's or a scheduled session, if one is still to do today. */
  session: { title: string; minutes: number; hard: boolean } | null;
  stepsLeft: number | null;
  proteinLeft: number | null;
  waterLeftMl: number | null;
  /** The plan's next meal, if any. */
  nextMeal: { slot: string; name: string } | null;
  /** Last night's sleep, minutes. */
  sleptMin: number | null;
};

export type NextUp = { kind: "session" | "easy" | "walk" | "protein" | "water" | "sleep" | "done"; title: string; detail: string; minutes?: number };

const walkMin = (steps: number) => Math.min(60, Math.max(10, Math.round(steps / 100 / 5) * 5));

export function nextUp(i: NextUpInput): NextUp[] {
  const out: NextUp[] = [];
  const evening = i.hour >= 21.5;
  if (evening) {
    out.push({ kind: "sleep", title: "Wind down for 7 hours of sleep", detail: i.sleptMin !== null && i.sleptMin < 420 ? "Last night was short; another short night pulls tomorrow's readiness down." : "Seven hours keeps readiness up for tomorrow." });
  }
  const session = i.session && !evening ? i.session : null;
  const sessionItem = (): NextUp | null =>
    session
      ? i.readiness !== null && i.readiness < 50 && session.hard
        ? { kind: "easy", title: "Go easy: a walk instead of the session", detail: `Readiness ${i.readiness}. ${session.title} comes back next time it's on the plan.`, minutes: 30 }
        : { kind: "session", title: session.title, detail: `${session.minutes} min${i.readiness !== null ? ` · readiness ${i.readiness}` : ""}`, minutes: session.minutes }
      : null;
  // Late afternoon on: the session first, while there's still time for it.
  if (session && i.hour >= 15) out.push(sessionItem()!);
  if (!evening && i.stepsLeft !== null && i.stepsLeft >= 1500 && i.hour >= 7) {
    out.push({ kind: "walk", title: `A ${walkMin(i.stepsLeft)}-minute walk`, detail: `${i.stepsLeft.toLocaleString("en-IN")} steps to your target`, minutes: walkMin(i.stepsLeft) });
  }
  if (!evening && i.proteinLeft !== null && i.proteinLeft >= 20 && i.hour >= 11) {
    out.push({ kind: "protein", title: `${Math.round(i.proteinLeft)} g protein to go`, detail: i.nextMeal ? `Next on your plan: ${i.nextMeal.name}` : "Curd, paneer, eggs, dal or a shake" });
  }
  if (session && i.hour < 15) out.push(sessionItem()!);
  if (!evening && i.waterLeftMl !== null && i.waterLeftMl >= 500) {
    out.push({ kind: "water", title: `${(i.waterLeftMl / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} L of water to go`, detail: "A glass now and with each meal" });
  }
  if (!out.length) out.push({ kind: "done", title: "You're on track today", detail: "Steps, protein and the session are done. Keep it easy." });
  return out.slice(0, 3);
}
