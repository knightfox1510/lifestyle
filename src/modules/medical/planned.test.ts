import { describe, expect, it } from "vitest";
import { addMonths, groupPlanned, nextAfterDone, testReminder, type PlannedTest } from "./planned";

const test1 = (due_on: string, extra: Partial<PlannedTest> = {}): PlannedTest => ({ id: "t", owner_id: "o", created_by: "o", title: "HbA1c", kind: "blood", due_on, due_time: null, place: null, fasting: false, repeat_months: null, notes: null, last_done_on: null, include_in_ai: true, ...extra });

describe("planned tests", () => {
  it("adds months, keeping the day where it can", () => {
    expect(addMonths("2027-01-15", 3)).toBe("2027-04-15");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2027-11-10", 3)).toBe("2028-02-10");
  });
  it("rolls a repeating test forward from the day it was done; a one-off finishes", () => {
    expect(nextAfterDone({ repeat_months: 3 }, "2027-01-20")).toBe("2027-04-20");
    expect(nextAfterDone({ repeat_months: null }, "2027-01-20")).toBeNull();
  });
  it("reminds a week before, the day before, on the day and once when overdue", () => {
    expect(testReminder(test1("2027-01-22"), "2027-01-15")?.when).toBe("week");
    expect(testReminder(test1("2027-01-16"), "2027-01-15")?.when).toBe("tomorrow");
    expect(testReminder(test1("2027-01-15"), "2027-01-15")?.when).toBe("today");
    expect(testReminder(test1("2027-01-12"), "2027-01-15")?.when).toBe("overdue");
    expect(testReminder(test1("2027-01-20"), "2027-01-15")).toBeNull();
    expect(testReminder(test1("2027-01-16"), "2027-01-15")?.key).toBe("test:t:2027-01-16:tomorrow");
  });
  it("groups overdue, next 30 days and later", () => {
    const g = groupPlanned([test1("2027-03-01"), test1("2027-01-10"), test1("2027-01-20")], "2027-01-15");
    expect([g.overdue.length, g.soon.length, g.later.length]).toEqual([1, 1, 1]);
  });
});
