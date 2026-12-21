/** Focus timer logic: pure, so it is unit-tested and shared by the screen. */

export const FOCUS_PRESETS = [15, 25, 45, 60] as const;
export const FOCUS_STORE_KEY = "hearth.focus.v1";

export type FocusSession = { goalId: string | null; goalTitle: string | null; minutes: number; endedAt: string };

/** Seconds left, never below zero. Based on the end time so it survives a sleeping tab. */
export function remainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** 0 to 1 of the climb covered. */
export function focusProgress(totalSeconds: number, left: number): number {
  if (totalSeconds <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - left / totalSeconds));
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Minutes focused on a calendar day (YYYY-MM-DD, in the given IANA zone). */
export function minutesOn(sessions: FocusSession[], day: string, tz: string): number {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  return sessions.filter((s) => fmt.format(new Date(s.endedAt)) === day).reduce((n, s) => n + s.minutes, 0);
}

/** Read saved sessions defensively: bad or foreign data is dropped, newest 50 kept. */
export function parseSessions(raw: string | null): FocusSession[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data
      .filter((s): s is FocusSession => !!s && typeof s.minutes === "number" && s.minutes > 0 && typeof s.endedAt === "string" && !Number.isNaN(Date.parse(s.endedAt)))
      .map((s) => ({ goalId: typeof s.goalId === "string" ? s.goalId : null, goalTitle: typeof s.goalTitle === "string" ? s.goalTitle : null, minutes: Math.round(s.minutes), endedAt: s.endedAt }))
      .slice(-50);
  } catch {
    return [];
  }
}
