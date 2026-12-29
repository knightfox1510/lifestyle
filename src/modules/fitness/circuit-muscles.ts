/** Which muscles a cardio routine works. Shown as "also worked", never counted as sets. Pure. */

import { findExercise } from "@/modules/fitness/library";
import { MUSCLES, type Muscle } from "@/modules/body/muscles";
import type { Routine } from "@/modules/fitness/circuit";

/** The offered cardio moves. A move of your own is looked up in the exercise library by name. */
const MOVES: Record<string, Muscle[]> = {
  "rope jump": ["calves", "quads", "shoulders"],
  "jumping jacks": ["calves", "shoulders", "quads"],
  "high knees": ["quads", "abs", "calves"],
  "mountain climbers": ["abs", "shoulders", "quads"],
  burpees: ["quads", "glutes", "chest", "shoulders", "triceps", "abs"],
  "butt kicks": ["hamstrings", "calves"],
  skaters: ["glutes", "quads", "hamstrings", "calves"],
  "squat jumps": ["quads", "glutes", "hamstrings", "calves"],
  "shadow boxing": ["shoulders", "triceps", "abs"],
  "plank jacks": ["abs", "shoulders"],
};

export function moveMuscles(name: string): Muscle[] {
  const known = MOVES[name.trim().toLowerCase()];
  if (known) return known;
  const e = findExercise(name);
  return e ? [e.muscle, ...e.helpers] : [];
}

/** The muscles worked by the routines in these logs: a routine is logged as "other", under its own name. */
export function alsoWorked(logs: { kind: string; title: string; external_id?: string | null }[], routines: Routine[]): Muscle[] {
  const hit = new Set(logs.filter((l) => l.kind === "other" && !l.external_id).flatMap((l) => routines.find((r) => r.name === l.title)?.moves ?? []).flatMap((m) => moveMuscles(m.name)));
  return MUSCLES.filter((m) => hit.has(m));
}
