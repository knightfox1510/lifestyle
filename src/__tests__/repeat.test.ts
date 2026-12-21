import { describe, expect, it, vi } from "vitest";
import { nextDue, stepOnce } from "@/modules/goals/repeat";

vi.mock("server-only", () => ({}));
import { spawnNextTask } from "@/lib/tasks";

describe("repeat dates", () => {
  it("steps by day, week and weekday", () => {
    expect(stepOnce("daily", "2027-01-31")).toBe("2027-02-01");
    expect(stepOnce("weekly", "2027-01-29")).toBe("2027-02-05");
    // 2027-01-08 is a Friday: the next weekday is Monday the 11th.
    expect(stepOnce("weekdays", "2027-01-08")).toBe("2027-01-11");
    expect(stepOnce("weekdays", "2027-01-09")).toBe("2027-01-11");
    expect(stepOnce("weekdays", "2027-01-11")).toBe("2027-01-12");
  });

  it("keeps the day of the month, clamped to short months and leap years", () => {
    expect(stepOnce("monthly", "2027-01-15")).toBe("2027-02-15");
    expect(stepOnce("monthly", "2027-01-31")).toBe("2027-02-28");
    expect(stepOnce("monthly", "2028-01-31")).toBe("2028-02-29");
    expect(stepOnce("monthly", "2027-12-10")).toBe("2028-01-10");
  });

  it("follows the old due date and always lands after today", () => {
    // Due Friday 8th, ticked on Saturday 9th: next is Friday 15th, not Saturday's.
    expect(nextDue("weekly", "2027-01-08", "2027-01-09")).toBe("2027-01-15");
    // Long overdue: catches up to the first date after today on the same rhythm.
    expect(nextDue("weekly", "2027-01-01", "2027-01-20")).toBe("2027-01-22");
    // No due date: counts from today.
    expect(nextDue("daily", null, "2027-01-09")).toBe("2027-01-10");
    // Ticked early: still not in the past or today.
    expect(nextDue("daily", "2027-01-12", "2027-01-09")).toBe("2027-01-13");
  });
});

/** A tiny stand-in for the Supabase client, recording what the code asks of it. */
function fakeDb(row: Record<string, unknown> | null) {
  const calls: { table: string; op: string; payload?: unknown; filters: string[] }[] = [];
  const builder = (op: string, payload?: unknown) => {
    const call = { table: "tasks", op, payload, filters: [] as string[] };
    calls.push(call);
    const b: Record<string, unknown> = {};
    for (const f of ["eq", "is", "not"]) b[f] = (...a: unknown[]) => (call.filters.push(`${f}:${a.join(":")}`), b);
    b.select = () => b;
    b.maybeSingle = async () => ({ data: row });
    b.then = (res: (v: unknown) => void) => res({ error: null });
    return b;
  };
  return { calls, db: { from: () => ({ update: (p: unknown) => builder("update", p), insert: (p: unknown) => builder("insert", p) }) } as never };
}

describe("spawning the next copy", () => {
  const row = { id: "t1", owner_id: "me", household_id: "h", goal_id: "g", title: "Water plants", est_minutes: 10, repeat: "weekly", due_date: "2027-01-08", done_at: "x", spawned_at: null };

  it("makes the next copy once, with a later due date and nothing planned", async () => {
    const { db, calls } = fakeDb(row);
    expect(await spawnNextTask(db, "t1", "2027-01-09")).toBe(true);
    const insert = calls.find((c) => c.op === "insert")!.payload as Record<string, unknown>;
    expect(insert).toMatchObject({ title: "Water plants", repeat: "weekly", due_date: "2027-01-15", goal_id: "g", owner_id: "me" });
    expect(insert).not.toHaveProperty("done_at");
    expect(insert).not.toHaveProperty("planned_date");
  });

  it("only acts on a ticked, repeating task that has not spawned yet", async () => {
    const { db, calls } = fakeDb(row);
    await spawnNextTask(db, "t1", "2027-01-09");
    const update = calls.find((c) => c.op === "update")!;
    expect(update.filters).toEqual(expect.arrayContaining(["is:spawned_at:", "not:repeat:is:", "not:done_at:is:"]));
  });

  it("does nothing when there is no such task, and scopes by owner when asked", async () => {
    const none = fakeDb(null);
    expect(await spawnNextTask(none.db, "t1", "2027-01-09")).toBe(false);
    expect(none.calls.some((c) => c.op === "insert")).toBe(false);
    const scoped = fakeDb(row);
    await spawnNextTask(scoped.db, "t1", "2027-01-09", "me");
    expect(scoped.calls[0].filters).toContain("eq:owner_id:me");
  });
});
