import "server-only";

import { findExercise } from "@/modules/fitness/library";
import { exerciseHistory, muscleRecency, sessionLabel, type LoggedSet } from "@/modules/fitness/recency";
import type { ExerciseContext, History } from "@/components/fitness/exercise-picker";

type T = (k: string, v?: Record<string, string | number>) => string;

/**
 * What the exercise library shows from your own sets: recent exercises, each muscle's last session and sets this week,
 * and each exercise's last session and best. From sets already loaded (newest first), so pages don't query twice.
 */
export function exerciseContext(rows: LoggedSet[], today: string, t: T): ExerciseContext {
  const recency = muscleRecency(rows, today);
  const history: History = {};
  const ago = (d: string) => { const n = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${d}T12:00:00Z`)) / 86_400_000); return n === 0 ? t("today") : n === 1 ? t("yesterday") : t("{n} days ago", { n }); };
  for (const name of new Set(rows.map((s) => s.exercise))) {
    const h = exerciseHistory(rows, name);
    if (!h) continue;
    const key = findExercise(name)?.id ?? name.toLowerCase();
    if (history[key]) continue;
    const top = h.lastSets[0];
    history[key] = { when: ago(h.lastDate), last: sessionLabel(h.lastSets), best: h.bestWeight ? `${h.bestWeight} kg` : `${h.bestReps} reps`, weight: top?.weight_kg ?? null, reps: top?.reps ?? 8 };
  }
  return { recent: [...new Set(rows.map((s) => s.exercise))].slice(0, 8), recency, history };
}
