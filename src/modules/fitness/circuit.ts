/** Cardio routines: timed moves with rests, repeated for rounds. Pure: limits, the timer's timeline, and where you are in it. */

export type Move = { name: string; /** Seconds, when this move differs from the routine's work time. */ work?: number };
export type Routine = { id: string; name: string; work: number; rest: number; roundRest: number; rounds: number; moves: Move[] };

export const LIMITS = { work: [5, 600], rest: [0, 300], roundRest: [0, 600], rounds: [1, 20], moves: 20, routines: 12 } as const;
export const CARDIO_MOVES = ["Rope jump", "Jumping jacks", "High knees", "Mountain climbers", "Burpees", "Butt kicks", "Skaters", "Squat jumps", "Shadow boxing", "Plank jacks"];
/** Seconds to get into place before the first move. */
export const READY_SECONDS = 5;

/** Offered until the person saves or deletes routines of their own. */
export const STARTER: Routine = { id: "starter", name: "Cardio circuit", work: 20, rest: 20, roundRest: 60, rounds: 3, moves: CARDIO_MOVES.slice(0, 5).map((name) => ({ name })) };
export const routinesOf = (saved: Routine[] | undefined) => saved ?? [STARTER];

export type Segment = { kind: "ready" | "work" | "rest" | "round"; seconds: number; /** The move being done, or coming next. */ move: string; round: number };

export function timeline(r: Routine): Segment[] {
  if (!r.moves.length) return [];
  const out: Segment[] = [{ kind: "ready", seconds: READY_SECONDS, move: r.moves[0].name, round: 1 }];
  for (let round = 1; round <= r.rounds; round++) {
    r.moves.forEach((m, i) => {
      out.push({ kind: "work", seconds: m.work ?? r.work, move: m.name, round });
      const next = r.moves[i + 1];
      if (next && r.rest) out.push({ kind: "rest", seconds: r.rest, move: next.name, round });
      else if (!next && round < r.rounds && r.roundRest) out.push({ kind: "round", seconds: r.roundRest, move: r.moves[0].name, round: round + 1 });
    });
  }
  return out;
}

/** The routine's length, without the get-ready count. */
export const totalSeconds = (r: Routine) => timeline(r).slice(1).reduce((a, s) => a + s.seconds, 0);
export const startOf = (segments: Segment[], index: number) => segments.slice(0, index).reduce((a, s) => a + s.seconds, 0);

/** Which segment `elapsed` seconds falls in, and the whole seconds left of it; null once the routine is over. */
export function positionAt(segments: Segment[], elapsed: number): { index: number; left: number } | null {
  let end = 0;
  for (let index = 0; index < segments.length; index++) {
    end += segments[index].seconds;
    if (elapsed < end) return { index, left: Math.ceil(end - elapsed) };
  }
  return null;
}

/** "45 s", "2 min", "2 min 30 s". */
export const clockText = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`);
