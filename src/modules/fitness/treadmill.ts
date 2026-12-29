/** Treadmill sessions: a few segments at a speed and incline. Pure. */

export type Segment = { minutes: number; speed: number; incline: number };
export type Treadmill = { segments: Segment[]; kcal: number | null };

export const TREADMILL = { segments: 10, minutes: [1, 180], speed: [1, 20], incline: [0, 30] } as const;
/** From this speed (km/h) it's a run. */
export const RUN_FROM = 8;

export const treadmillMinutes = (s: Segment[]) => s.reduce((a, x) => a + x.minutes, 0);
export const treadmillKm = (s: Segment[]) => Math.round(s.reduce((a, x) => a + (x.speed * x.minutes) / 60, 0) * 100) / 100;
export const treadmillKind = (s: Segment[]): "walk" | "run" => (s.some((x) => x.speed >= RUN_FROM) ? "run" : "walk");

/**
 * Calories burned, estimated with the American College of Sports Medicine's treadmill equations: oxygen use from
 * speed and incline (ml/kg/min), at about 5 kcal a litre. Null without a weight.
 */
export function treadmillKcal(s: Segment[], weightKg: number | null): number | null {
  if (!weightKg) return null;
  const kcal = s.reduce((a, x) => {
    const v = (x.speed * 1000) / 60; // metres a minute
    const grade = x.incline / 100;
    const vo2 = x.speed >= RUN_FROM ? 0.2 * v + 0.9 * v * grade + 3.5 : 0.1 * v + 1.8 * v * grade + 3.5;
    return a + ((vo2 * weightKg) / 1000) * 5 * x.minutes;
  }, 0);
  return Math.round(kcal);
}
