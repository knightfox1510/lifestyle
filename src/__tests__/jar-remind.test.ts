import { describe, expect, it } from "vitest";
import { jarReminder } from "@/modules/jars/remind";

describe("jarReminder", () => {
  it("does nothing without a day", () => {
    expect(jarReminder({ day: null, today: "2026-03-05", deposits: [] })).toBeNull();
  });
  it("is due on the day", () => {
    expect(jarReminder({ day: 5, today: "2026-03-05", deposits: [] })).toBe("due");
  });
  it("chases three days later", () => {
    expect(jarReminder({ day: 5, today: "2026-03-08", deposits: [] })).toBe("chase");
  });
  it("stays quiet on other days", () => {
    for (const d of ["2026-03-04", "2026-03-06", "2026-03-07", "2026-03-09"]) expect(jarReminder({ day: 5, today: d, deposits: [] })).toBeNull();
  });
  it("stops once money went in this month since the day", () => {
    expect(jarReminder({ day: 5, today: "2026-03-08", deposits: ["2026-03-06"] })).toBeNull();
    expect(jarReminder({ day: 5, today: "2026-03-05", deposits: ["2026-03-05"] })).toBeNull();
  });
  it("ignores last month's and earlier-this-month deposits", () => {
    expect(jarReminder({ day: 5, today: "2026-03-05", deposits: ["2026-02-27"] })).toBe("due");
    expect(jarReminder({ day: 5, today: "2026-03-08", deposits: ["2026-03-02"] })).toBe("chase");
  });
});
