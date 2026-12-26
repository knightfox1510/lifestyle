/**
 * The window of Today's day timeline. "day": 8 to 20, widened to whole even hours so anything earlier or later
 * (a 07:00 dose, a 22:00 meeting) still fits. "full": the whole 24 hours. Pure.
 */
export const DAY_RANGE_COOKIE = "hearth_dayrange";
export type DayRangeMode = "day" | "full";

export function dayRange(mode: DayRangeMode, minutes: number[]): { from: number; to: number; ticks: number[] } {
  if (mode === "full") return { from: 0, to: 24 * 60, ticks: [0, 4, 8, 12, 16, 20, 24] };
  const inDay = minutes.filter((m) => m >= 0 && m <= 24 * 60);
  const lo = Math.min(8 * 60, ...inDay);
  const hi = Math.max(20 * 60, ...inDay);
  const from = Math.max(0, Math.floor(lo / 120) * 2);
  const to = Math.min(24, Math.ceil(hi / 120) * 2);
  const step = to - from > 14 ? 4 : 2;
  const ticks: number[] = [];
  for (let h = from; h <= to; h += step) ticks.push(h);
  if (ticks.at(-1) !== to) ticks.push(to);
  return { from: from * 60, to: to * 60, ticks };
}
