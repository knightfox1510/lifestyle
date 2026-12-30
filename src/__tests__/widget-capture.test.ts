import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates";
import { isNewTask, newTask, plannedDate } from "@/modules/widget/capture";

describe("quick capture from the phone", () => {
  it("tells a new task from a tick", () => {
    expect(isNewTask({ title: "Call the bank" })).toBe(true);
    expect(isNewTask({ title: "Call the bank", when: "tomorrow" })).toBe(true);
    expect(isNewTask({ id: "5f1c3c52-3f4e-4d3a-9a51-1d2b3c4d5e6f", done: true })).toBe(false);
    expect(isNewTask({ title: "   " })).toBe(false);
    expect(isNewTask({ title: "x".repeat(161) })).toBe(false);
    expect(isNewTask(null)).toBe(false);
  });

  it("plans it for the day asked", () => {
    expect(newTask.parse({ title: " Buy oats " })).toEqual({ title: "Buy oats", when: "today" });
    expect(plannedDate("today", "2026-12-31", addDays)).toBe("2026-12-31");
    expect(plannedDate("tomorrow", "2026-12-31", addDays)).toBe("2027-01-01");
    expect(plannedDate("someday", "2026-12-31", addDays)).toBeNull();
  });
});
