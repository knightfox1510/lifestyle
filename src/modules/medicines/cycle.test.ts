import { describe, expect, it } from "vitest";
import { amountOn, averageAmount, describeCycle, doseChangeTomorrow, stepOn, validSteps } from "./cycle";

const med = { dose_amount: 2, start_date: "2027-01-01", dose_steps: [{ amount: 2, days: 14 }, { amount: 1, days: 14 }], dose_steps_repeat: true };

describe("dose cycles", () => {
  it("2 tablets for 14 days, then 1 for 14, then again", () => {
    expect(amountOn(med, "2027-01-01")).toBe(2);
    expect(amountOn(med, "2027-01-14")).toBe(2);
    expect(amountOn(med, "2027-01-15")).toBe(1);
    expect(amountOn(med, "2027-01-28")).toBe(1);
    expect(amountOn(med, "2027-01-29")).toBe(2);
    expect(amountOn(med, "2027-03-01")).toBe(2); // day 60 of the plan = day 4 of the third 2-tablet block
  });
  it("says where in the cycle you are and what's next", () => {
    expect(stepOn(med, "2027-01-10")).toEqual({ index: 0, amount: 2, day: 10, of: 14, next: { date: "2027-01-15", amount: 1 } });
    expect(stepOn(med, "2027-01-28")).toMatchObject({ index: 1, day: 14, next: { date: "2027-01-29", amount: 2 } });
    expect(stepOn(med, "2026-12-31")).toBeNull();
  });
  it("a taper stays on its last step", () => {
    const taper = { ...med, dose_steps: [{ amount: 3, days: 5 }, { amount: 2, days: 5 }, { amount: 1, days: 5 }], dose_steps_repeat: false };
    expect(amountOn(taper, "2027-01-06")).toBe(2);
    expect(amountOn(taper, "2027-02-20")).toBe(1);
    expect(stepOn(taper, "2027-02-20")?.next).toBeNull();
    expect(averageAmount(taper, "2027-02-20")).toBe(1);
  });
  it("breaks have a dose of 0; averages and descriptions", () => {
    const pill = { ...med, dose_amount: 1, dose_steps: [{ amount: 1, days: 21 }, { amount: 0, days: 7 }] };
    expect(amountOn(pill, "2027-01-25")).toBe(0);
    expect(averageAmount(med)).toBe(1.5);
    expect(describeCycle(med.dose_steps, "tablet", true)).toBe("2 tablets × 14 days → 1 tablet × 14 days, repeating");
    expect(describeCycle(pill.dose_steps, "tablet", true)).toBe("1 tablet × 21 days → break × 7 days, repeating");
  });
  it("checks steps", () => {
    expect(validSteps([{ amount: 2, days: 14 }])).toMatch(/two steps/);
    expect(validSteps([{ amount: 0, days: 14 }, { amount: 0, days: 3 }])).toMatch(/needs a dose/);
    expect(validSteps(med.dose_steps)).toBeNull();
  });
});

describe("dose change reminders", () => {
  it("fires the day before a step with a different dose, not otherwise", () => {
    expect(doseChangeTomorrow(med, "2027-01-14")).toEqual({ date: "2027-01-15", amount: 1, from: 2, days: 14 });
    expect(doseChangeTomorrow(med, "2027-01-28")).toEqual({ date: "2027-01-29", amount: 2, from: 1, days: 14 });
    expect(doseChangeTomorrow(med, "2027-01-10")).toBeNull();
    expect(doseChangeTomorrow(med, "2026-12-31")).toBeNull(); // starting tomorrow: the normal dose reminder covers it
    expect(doseChangeTomorrow({ ...med, end_date: "2027-01-14" }, "2027-01-14")).toBeNull();
    const pill = { ...med, dose_steps: [{ amount: 1, days: 21 }, { amount: 0, days: 7 }] };
    expect(doseChangeTomorrow(pill, "2027-01-21")).toMatchObject({ amount: 0, days: 7 });
    expect(doseChangeTomorrow(pill, "2027-01-28")).toMatchObject({ amount: 1, from: 0 });
  });
});
