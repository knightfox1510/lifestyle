/** Routines: a short checklist run in one go. Pure: templates, which one fits now, progress. */

export const STEP_KINDS = ["water", "supplements", "weight", "timer", "habit", "checkin", "note", "custom"] as const;
export type StepKind = (typeof STEP_KINDS)[number];
export type Step = { key: string; kind: StepKind; label: string; ml?: number; minutes?: number; habitId?: string };
export type Part = "morning" | "evening" | "any";
export type RoutineDef = { name: string; emoji: string; part: Part; steps: Step[] };

export const TEMPLATES: Record<"morning" | "evening", RoutineDef> = {
  morning: {
    name: "Morning",
    emoji: "🌅",
    part: "morning",
    steps: [
      { key: "water", kind: "water", label: "A big glass of water", ml: 500 },
      { key: "supps", kind: "supplements", label: "Morning supplements" },
      { key: "weigh", kind: "weight", label: "Weigh in" },
      { key: "stretch", kind: "timer", label: "Stretch", minutes: 5 },
    ],
  },
  evening: {
    name: "Evening",
    emoji: "🌙",
    part: "evening",
    steps: [
      { key: "supps", kind: "supplements", label: "Evening supplements" },
      { key: "note", kind: "note", label: "One line about today" },
      { key: "check", kind: "checkin", label: "Check-in: mood, energy, sleep" },
      { key: "tomorrow", kind: "custom", label: "Lay out tomorrow" },
    ],
  },
};

/** The part of the day a routine is for, by the local hour: morning 4–11, evening 18–23. */
export function partNow(hour: number): "morning" | "evening" | null {
  if (hour >= 4 && hour < 12) return "morning";
  if (hour >= 18) return "evening";
  return null;
}

/** The routines to offer now, unfinished first. */
export function routinesNow<R extends { part: Part; steps: Step[] }>(list: R[], hour: number, doneOf: (r: R) => string[]): R[] {
  const p = partNow(hour);
  return list.filter((r) => r.steps.length && (r.part === "any" ? p !== null : r.part === p)).sort((a, b) => Number(isComplete(a.steps, doneOf(a))) - Number(isComplete(b.steps, doneOf(b))));
}

export const isComplete = (steps: Step[], done: string[]) => steps.every((s) => done.includes(s.key));

/** The first step not done yet (null when finished). */
export const nextStep = (steps: Step[], done: string[]) => steps.find((s) => !done.includes(s.key)) ?? null;

/** A fresh key for a new step that doesn't clash with the others. */
export function stepKey(kind: StepKind, taken: string[]): string {
  for (let i = 1; ; i++) if (!taken.includes(`${kind}${i}`)) return `${kind}${i}`;
}
