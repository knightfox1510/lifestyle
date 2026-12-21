import { describe, expect, it } from "vitest";
import { afterUndo, bucket, dueIn, fairness, nextAssignee, nextDueAfter, sortChores, weekTally } from "@/modules/chores/logic";

const today = "2026-12-23"; // a Wednesday; the week is 21-27 Dec

describe("what is due", () => {
  it("counts days, and buckets them", () => {
    expect(dueIn({ next_due_on: "2026-12-21" }, today)).toBe(-2);
    expect(bucket({ next_due_on: "2026-12-21" }, today)).toBe("overdue");
    expect(bucket({ next_due_on: today }, today)).toBe("today");
    expect(bucket({ next_due_on: "2026-12-30" }, today)).toBe("week");
    expect(bucket({ next_due_on: "2026-12-31" }, today)).toBe("later");
  });
  it("schedules the next time from the day it was done, across month ends", () => {
    expect(nextDueAfter("2026-12-30", 3)).toBe("2027-01-02");
  });
  it("puts the most overdue first", () => {
    const s = sortChores([{ name: "B", next_due_on: "2026-12-25" }, { name: "A", next_due_on: "2026-12-25" }, { name: "C", next_due_on: "2026-12-20" }]);
    expect(s.map((c) => c.name)).toEqual(["C", "A", "B"]);
  });
});

describe("whose turn", () => {
  const members = ["e", "f"];
  it("passes the turn to the other person when a chore alternates", () => {
    expect(nextAssignee({ assign: "alternate", assigned_to: "e" }, members, "e")).toBe("f");
    expect(nextAssignee({ assign: "alternate", assigned_to: "f" }, members, "f")).toBe("e");
    // if the other person did it instead, the turn still moves on from the one who did it
    expect(nextAssignee({ assign: "alternate", assigned_to: "e" }, members, "f")).toBe("e");
  });
  it("leaves a chore alone that anyone can do, or when there is no one to pass to", () => {
    expect(nextAssignee({ assign: "anyone", assigned_to: null }, members, "e")).toBeNull();
    expect(nextAssignee({ assign: "alternate", assigned_to: "e" }, ["e"], "e")).toBe("e");
  });
});

describe("the week's tally", () => {
  const log = [
    { done_by: "e", done_on: "2026-12-20", points: 5 }, // last Sunday: not this week
    { done_by: "e", done_on: "2026-12-21", points: 2 },
    { done_by: "f", done_on: "2026-12-22", points: 3 },
    { done_by: "e", done_on: "2026-12-23", points: 4 },
    { done_by: "f", done_on: "2026-12-28", points: 9 }, // next Monday
  ];
  it("adds up each person's points for the Monday-to-Sunday week only", () => {
    expect(weekTally(log, ["e", "f"], today)).toEqual([{ userId: "e", points: 6, count: 2 }, { userId: "f", points: 3, count: 1 }]);
  });
  it("says who is ahead, or that it is even, or nothing yet", () => {
    expect(fairness(weekTally(log, ["e", "f"], today))).toEqual({ state: "ahead", leader: "e", trailer: "f", gap: 3 });
    expect(fairness([{ userId: "e", points: 4, count: 2 }, { userId: "f", points: 3, count: 1 }]).state).toBe("even");
    expect(fairness(weekTally([], ["e", "f"], today)).state).toBe("none");
    expect(fairness([{ userId: "e", points: 5, count: 1 }]).state).toBe("none");
  });
});

describe("undo", () => {
  it("goes back to the previous time it was done", () => {
    expect(afterUndo({ every_days: 7, created_at: "2026-12-01T10:00:00Z" }, [{ done_on: "2026-12-10" }, { done_on: "2026-12-17" }])).toEqual({ last_done_on: "2026-12-17", next_due_on: "2026-12-24" });
  });
  it("goes back to the day it was made if it was never done", () => {
    expect(afterUndo({ every_days: 7, created_at: "2026-12-01T10:00:00Z" }, [])).toEqual({ last_done_on: null, next_due_on: "2026-12-01" });
  });
});
