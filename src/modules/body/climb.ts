/** The goal as a climb: start weight at the foot, target at the summit, milestones as camps. Pure. */

export type Camp = { kg: number; at: number; reached: boolean };

/** How far up (0–1) a weight is between start and target; works for losing or gaining. */
export const climbAt = (start: number, target: number, kg: number) => (start === target ? 1 : Math.max(0, Math.min(1, (start - kg) / (start - target))));

/**
 * Camps on the way up: your milestones between start and target, or a camp at each quarter if you
 * set none. "Reached" is by the latest weight.
 */
export function camps(start: number, target: number, latest: number, milestones: number[]): Camp[] {
  const lo = Math.min(start, target), hi = Math.max(start, target);
  let kgs = milestones.filter((m) => m > lo && m < hi);
  if (!kgs.length) kgs = [0.25, 0.5, 0.75].map((f) => Math.round((start + (target - start) * f) * 10) / 10);
  const now = climbAt(start, target, latest);
  return [...new Set(kgs)].map((kg) => ({ kg, at: climbAt(start, target, kg), reached: now >= climbAt(start, target, kg) })).sort((a, b) => a.at - b.at);
}

/** A point on a polyline, `t` (0–1) of the way along it by length. */
export function along(points: [number, number][], t: number): [number, number] {
  const seg = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let left = Math.max(0, Math.min(1, t)) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) {
      const f = seg[i] ? Math.min(1, left / seg[i]) : 0;
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * f, points[i][1] + (points[i + 1][1] - points[i][1]) * f];
    }
    left -= seg[i];
  }
  return points[points.length - 1];
}

/** Camps reached that this device hasn't celebrated yet (and the summit, once). */
export function newlyReached(reached: number[], seen: number[] | null): number[] {
  if (seen === null) return []; // first look: nothing to celebrate, the past is the past
  return reached.filter((kg) => !seen.includes(kg));
}
