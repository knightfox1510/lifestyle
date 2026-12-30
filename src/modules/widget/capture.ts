import { z } from "zod";

/** A task typed on the phone's home screen (Forge's quick capture). */
export const newTask = z.object({
  title: z.string().trim().min(1).max(160),
  when: z.enum(["today", "tomorrow", "someday"]).default("today"),
});

/** The day the new task is planned for: today, tomorrow, or none ("someday"). */
export function plannedDate(when: z.infer<typeof newTask>["when"], today: string, addDays: (d: string, n: number) => string): string | null {
  return when === "today" ? today : when === "tomorrow" ? addDays(today, 1) : null;
}

/** A request with an id ticks an existing task; anything else with a title is a new one. */
export function isNewTask(raw: unknown): boolean {
  return !!raw && typeof raw === "object" && !("id" in raw) && newTask.safeParse(raw).success;
}
