import { describe, expect, it } from "vitest";
import { STARTER, clockText, positionAt, routinesOf, startOf, timeline, totalSeconds } from "@/modules/fitness/circuit";

describe("cardio routines", () => {
  it("20 s work and rest, five moves, a minute between three rounds is 11 minutes", () => {
    expect(totalSeconds(STARTER)).toBe(660);
    const t = timeline(STARTER);
    expect(t.slice(0, 3).map((s) => [s.kind, s.seconds, s.move])).toEqual([["ready", 5, "Rope jump"], ["work", 20, "Rope jump"], ["rest", 20, "Jumping jacks"]]);
    // After the last move comes the round rest, not a move rest; nothing after the very last.
    const lastOfFirst = t.findIndex((s) => s.kind === "work" && s.move === "Burpees");
    expect(t[lastOfFirst + 1]).toMatchObject({ kind: "round", seconds: 60, round: 2 });
    expect(t.at(-1)).toMatchObject({ kind: "work", move: "Burpees", round: 3 });
  });
  it("one move can have its own time, and rests can be zero", () => {
    const r = { ...STARTER, rest: 0, roundRest: 0, rounds: 2, moves: [{ name: "A" }, { name: "B", work: 45 }] };
    expect(totalSeconds(r)).toBe(130);
    expect(timeline(r).map((s) => s.kind)).toEqual(["ready", "work", "work", "work", "work"]);
  });
  it("knows where you are", () => {
    const t = timeline(STARTER);
    expect(positionAt(t, 0)).toEqual({ index: 0, left: 5 });
    expect(positionAt(t, 5)).toEqual({ index: 1, left: 20 });
    expect(positionAt(t, 24.2)).toEqual({ index: 1, left: 1 });
    expect(positionAt(t, startOf(t, 2))).toEqual({ index: 2, left: 20 });
    expect(positionAt(t, 665)).toBeNull();
  });
  it("offers the starter until routines are saved, even if all were then deleted", () => {
    expect(routinesOf(undefined)).toEqual([STARTER]);
    expect(routinesOf([])).toEqual([]);
    expect(clockText(150)).toBe("2 min 30 s");
  });
});
