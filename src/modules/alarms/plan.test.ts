import { describe, expect, it } from "vitest";
import type { Medicine } from "@/lib/types";
import type { PlannedTest } from "@/modules/medical/planned";
import { planAlarms } from "./plan";

const med = (id: string, name: string, times: string[], extra: Partial<Medicine> = {}): Medicine => ({
  id, owner_id: "o", created_by: "o", household_id: "h", name, strength: null, form: "tablet", dose_amount: 1, dose_unit: "tablet", instructions: null,
  times, days_of_week: null, start_date: "2027-01-01", end_date: null, stock_count: null, refill_threshold: null, reason: null, prescribed_by: null,
  active: true, include_in_ai: true, ...extra,
});
const test = (extra: Partial<PlannedTest>): PlannedTest => ({ id: "t1", owner_id: "o", created_by: "o", title: "HbA1c", kind: "blood", due_on: "2027-01-11", due_time: "08:00", place: "Thyrocare", fasting: true, repeat_months: null, notes: null, last_done_on: null, include_in_ai: true, ...extra });

describe("alarm plan", () => {
  it("groups doses due together, skips logged and past ones, covers two days", () => {
    const a = planAlarms({
      today: "2027-01-10", now: "09:00", privacy: "full", tests: [],
      medicines: [med("a", "Thyronorm", ["08:00", "20:00"]), med("b", "Metformin", ["20:00"]), med("c", "Vit D", ["20:00"])],
      doses: [{ medicine_id: "c", scheduled_date: "2027-01-10", scheduled_time: "20:00" }],
    });
    const today20 = a.find((x) => x.id === "dose:2027-01-10:20:00")!;
    expect(today20.title).toBe("2 medicines");
    expect(today20.items.map((i) => i.label)).toEqual(["Metformin", "Thyronorm"]);
    expect(a.some((x) => x.id === "dose:2027-01-10:08:00")).toBe(false);
    expect(a.find((x) => x.id === "dose:2027-01-11:20:00")?.items).toHaveLength(3);
  });
  it("hides names on a private phone", () => {
    const a = planAlarms({ today: "2027-01-10", now: "07:00", privacy: "private", tests: [test({})], doses: [], medicines: [med("a", "Thyronorm", ["08:00"])] });
    expect(a[0].title).toBe("Medicine");
    expect(JSON.stringify(a)).not.toMatch(/Thyronorm|HbA1c|Thyrocare/);
  });
  it("rings the evening before a dose cycle changes, and shows the step on the dose", () => {
    const m = med("a", "Thyronorm", ["08:00"], { dose_amount: 2, start_date: "2027-01-01", dose_steps: [{ amount: 2, days: 14 }, { amount: 1, days: 14 }] });
    const a = planAlarms({ today: "2027-01-14", now: "07:00", privacy: "full", tests: [], doses: [], medicines: [m] });
    expect(a.find((x) => x.kind === "dose_change")).toMatchObject({ date: "2027-01-14", time: "20:00", title: "Thyronorm changes tomorrow", body: "From tomorrow: 1 tablet per dose, for 14 days." });
    expect(a.find((x) => x.id === "dose:2027-01-15:08:00")?.items[0]).toMatchObject({ dose: "1 tablet", note: "Dose changed today · Day 1 of 14" });
  });
  it("fasting cut-off the night before, and leave-now on the day", () => {
    const a = planAlarms({ today: "2027-01-10", now: "12:00", privacy: "full", doses: [], medicines: [], tests: [test({})] });
    expect(a.find((x) => x.kind === "fast")).toMatchObject({ date: "2027-01-10", time: "22:00", title: "Stop eating now" });
    expect(a.find((x) => x.kind === "leave")).toMatchObject({ date: "2027-01-11", time: "07:15", title: "HbA1c at 08:00" });
    const late = planAlarms({ today: "2027-01-10", now: "12:00", privacy: "full", doses: [], medicines: [], tests: [test({ due_time: "11:00" })] });
    expect(late.find((x) => x.kind === "fast")).toMatchObject({ date: "2027-01-10", time: "22:00" }); // not 01:00
    const afternoon = planAlarms({ today: "2027-01-10", now: "12:00", privacy: "full", doses: [], medicines: [], tests: [test({ due_on: "2027-01-11", due_time: "17:00" })] });
    expect(afternoon.find((x) => x.kind === "fast")).toMatchObject({ date: "2027-01-11", time: "07:00" });
  });
});
