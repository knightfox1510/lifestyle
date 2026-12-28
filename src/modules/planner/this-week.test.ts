import { expect, it } from "vitest";
import { thisWeekRows } from "./this-week";

const days = ["2027-01-04", "2027-01-05", "2027-01-06"];

it("counts sessions once a day and days that reached each target", () => {
  expect(thisWeekRows({
    days,
    strength: { target: 4, dates: ["2027-01-04", "2027-01-04", "2027-01-06", "2026-12-30"] },
    protein: { goal: 130, byDay: { "2027-01-04": 140, "2027-01-05": 90 } },
    water: { goal: 2000, byDay: { "2027-01-05": 2000 } },
  })).toEqual([{ key: "strength", done: 2, target: 4 }, { key: "protein", done: 1, target: 5 }, { key: "water", done: 1, target: 6 }]);
});

it("has no card for water alone", () => {
  expect(thisWeekRows({ days, strength: null, protein: null, water: { goal: 2000, byDay: {} } })).toEqual([]);
});
