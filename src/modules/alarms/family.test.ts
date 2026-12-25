import { describe, expect, it } from "vitest";
import type { Medicine } from "@/lib/types";
import { lateDoses } from "./family";

const med = (id: string, times: string[]): Medicine => ({
  id, owner_id: "o", created_by: "o", household_id: "h", name: id, strength: null, form: "tablet", dose_amount: 1, dose_unit: "tablet", instructions: null,
  times, days_of_week: null, start_date: "2027-01-01", end_date: null, stock_count: null, refill_threshold: null, reason: null, prescribed_by: null, active: true, include_in_ai: true,
});

describe("late doses for family", () => {
  const base = { medicines: [med("a", ["08:00", "20:00"]), med("b", ["08:00"])], doses: [], skipped: new Set<string>(), today: "2027-01-10", after: 60 };
  it("one heads-up per time, an hour on, with every unmarked medicine", () => {
    expect(lateDoses({ ...base, now: "09:05" })).toEqual([{ time: "08:00", medicineIds: ["a", "b"] }]);
    expect(lateDoses({ ...base, now: "08:30" })).toEqual([]);
    expect(lateDoses({ ...base, now: "09:30" })).toEqual([]); // past the window: sent once already
  });
  it("leaves out what's taken, skipped or skipped on purpose", () => {
    expect(lateDoses({ ...base, now: "09:05", doses: [{ medicine_id: "a", scheduled_time: "08:00" }] })).toEqual([{ time: "08:00", medicineIds: ["b"] }]);
    expect(lateDoses({ ...base, now: "09:05", skipped: new Set(["dose:a:08:00", "dose:b:08:00"]) })).toEqual([]);
  });
  it("doesn't wrap past midnight", () => {
    expect(lateDoses({ ...base, medicines: [med("c", ["23:30"])], now: "00:35" })).toEqual([]);
  });
});
