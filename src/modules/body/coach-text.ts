/** What the AI coach is told about strength training and recomposition. Pure: the caller loads the data. */
import { MUSCLES, MUSCLE_LABEL, setsByMuscle, topLifts, weeklyBand, type StrengthSet } from "@/modules/body/muscles";
import { composition, proteinTarget, readiness, recompVerdict, weeklyRate, type Point } from "@/modules/body/recomp";

const VERDICT_TEXT = {
  on_track: "on track (a fat-loss pace that keeps muscle)",
  too_fast: "losing too fast (over 1% of body weight a week, which risks muscle)",
  stalled: "stalled (weight flat for weeks)",
  gaining: "weight creeping up",
  early: "too few weigh-ins to judge",
} as const;

export function recompCoachText(o: {
  today: string;
  weekOf: (d: string) => string;
  sets: StrengthSet[];
  weights: Point[];
  bodyFat: Point[];
  proteinByDay: Map<string, number> | null;
  proteinGoal: number | null;
  wearable: { day: string; hrv_ms: number | null; resting_hr: number | null; sleep_minutes: number | null }[] | null;
  from28: string;
  last7: string[];
}): string | null {
  const lines: string[] = [];
  const w28 = o.weights.filter((p) => p.date >= o.from28);
  const latest = o.weights.at(-1)?.value ?? null;
  if (latest !== null) {
    const rate = weeklyRate(w28);
    const fatRate = weeklyRate(o.bodyFat.filter((p) => p.date >= o.from28));
    const fat = o.bodyFat.at(-1)?.value ?? null;
    const comp = fat !== null ? composition(latest, fat) : null;
    lines.push(`Recomposition (their main goal is fat loss while keeping or building muscle): latest weight ${latest} kg${rate !== null ? `, trend ${rate > 0 ? "+" : ""}${rate} kg a week over 4 weeks` : ""}${comp ? `, body fat ${fat}% (lean ${comp.leanKg} kg, fat ${comp.fatKg} kg)` : ""}${fatRate !== null ? `, body fat trend ${fatRate > 0 ? "+" : ""}${fatRate} points a week` : ""}. Verdict: ${VERDICT_TEXT[recompVerdict({ weightRate: rate, weightKg: latest, fatRate })]}.`);
  }
  const pGoal = o.proteinGoal ?? (latest !== null ? proteinTarget(latest) : null);
  if (o.proteinByDay && pGoal) {
    const logged = o.last7.filter((d) => (o.proteinByDay!.get(d) ?? 0) > 0);
    if (logged.length) {
      const hit = logged.filter((d) => (o.proteinByDay!.get(d) ?? 0) >= pGoal).length;
      const avg = Math.round(logged.reduce((a, d) => a + (o.proteinByDay!.get(d) ?? 0), 0) / logged.length);
      lines.push(`Protein: target ${pGoal} g a day${o.proteinGoal ? "" : " (1.6 g per kg)"}; hit on ${hit} of ${logged.length} logged days in the last week, averaging ${avg} g.`);
    }
  }
  if (o.sets.length) {
    const by = setsByMuscle(o.sets, o.from28);
    const per = (m: (typeof MUSCLES)[number]) => Math.round((by[m] / 4) * 10) / 10;
    const trained = MUSCLES.filter((m) => per(m) > 0).sort((a, b) => per(b) - per(a));
    const light = MUSCLES.filter((m) => ["none", "low"].includes(weeklyBand(per(m))));
    const days = new Set(o.sets.filter((s) => s.performed_on >= o.from28).map((s) => s.performed_on)).size;
    lines.push(`Strength training, last 4 weeks: ${days} lifting days. Hard sets a week by muscle (main muscle 1, helpers ½): ${trained.map((m) => `${MUSCLE_LABEL[m].toLowerCase()} ${per(m)}`).join(", ") || "none"}.${light.length ? ` Light or untrained: ${light.map((m) => MUSCLE_LABEL[m].toLowerCase()).join(", ")}.` : ""} About 10–20 hard sets a week per big muscle is the usual range for keeping and building muscle in a deficit.`);
    const lifts = topLifts(o.sets, o.weekOf);
    if (lifts.length) lines.push(`Top lifts (estimated one-rep max by week, oldest to newest): ${lifts.map((l) => `${l.name} ${l.trend.map((v) => Math.round(v)).join(" → ")} kg`).join("; ")}. Falling estimates during a deficit are a warning sign for muscle loss.`);
  }
  if (o.wearable?.length) {
    const r = readiness(o.wearable, o.today);
    if (r) lines.push(`Readiness today ${r.score}/100 (HRV ${r.hrv ?? "?"} ms vs normal ${r.hrvBase ?? "?"}, resting HR ${r.rhr ?? "?"} vs normal ${r.rhrBase ?? "?"}, sleep ${r.sleep !== null ? `${Math.floor(r.sleep / 60)}h ${r.sleep % 60}m` : "?"}). Lower readiness: suggest lighter training that day.`);
  }
  return lines.length ? lines.join("\n") : null;
}
