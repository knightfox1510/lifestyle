import { localDate, localTime } from "@/lib/dates";
import type { Treadmill } from "@/modules/fitness/treadmill";

/** How a walk taken only to reach the step goal is marked: it doesn't stand in for a planned walk. */
export const STEP_WALK = "Step walk";

/** A logged workout as the day's list shows it. */
export type LoggedWorkout = { id: string; title: string; kind: string; minutes: number | null; /** "HH:MM", or null when it isn't known. */ time: string | null; band: boolean; treadmill?: Treadmill | null };

export type LogRow = { id: string; title: string; kind: string; duration_minutes: number | null; performed_on: string; created_at: string; started_at: string | null; external_id: string | null; treadmill?: Treadmill | null };

/**
 * When a workout started: what you set; else when the band says; else, if it was logged on the day itself, that long
 * before you logged it.
 */
export function startTime(l: Omit<LogRow, "id" | "title" | "kind">, tz: string): string | null {
  if (l.started_at) return localTime(l.started_at, tz);
  const band = l.external_id?.match(/^hc:(\d+)$/);
  if (band) return localTime(new Date(Number(band[1])), tz);
  if (localDate(l.created_at, tz) !== l.performed_on) return null;
  const at = new Date(Date.parse(l.created_at) - (l.duration_minutes ?? 0) * 60_000);
  return localDate(at, tz) === l.performed_on ? localTime(at, tz) : "00:00";
}

export function toLogged(l: LogRow, tz: string): LoggedWorkout {
  return { id: l.id, title: l.title, kind: l.kind, minutes: l.duration_minutes, time: startTime(l, tz), band: Boolean(l.external_id), treadmill: l.treadmill ?? null };
}
