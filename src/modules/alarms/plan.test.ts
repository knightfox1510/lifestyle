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
  it("supplements ring per time of day, skip ticked ones, and hide names on a private phone", () => {
    const supplements = [
      { id: "d3", name: "Vitamin D3", dose: "60,000 IU", time: "08:00", dueOn: ["2027-01-10", "2027-01-11"], pill_color: "yellow", stock_count: 2 },
      { id: "b12", name: "B12", dose: "1 tablet", time: "08:00", dueOn: ["2027-01-10", "2027-01-11"] },
      { id: "mg", name: "Magnesium", dose: null, time: "22:00", dueOn: ["2027-01-11"] },
    ];
    const a = planAlarms({ today: "2027-01-10", now: "07:00", privacy: "full", tests: [], doses: [], medicines: [], supplements, suppTaken: new Set(["b12|2027-01-10"]) });
    const today8 = a.find((x) => x.id === "supp:2027-01-10:08:00")!;
    expect(today8.kind).toBe("supp");
    expect(today8.items.map((i) => [i.label, i.supp, i.low])).toEqual([["Vitamin D3", true, true]]);
    expect(today8.speak).toBe("Time for your supplements: Vitamin D3.");
    expect(a.find((x) => x.id === "supp:2027-01-11:08:00")?.title).toBe("2 supplements");
    expect(a.some((x) => x.id === "supp:2027-01-10:22:00")).toBe(false);
    const hidden = planAlarms({ today: "2027-01-10", now: "07:00", privacy: "private", tests: [], doses: [], medicines: [], supplements });
    expect(JSON.stringify(hidden)).not.toMatch(/Vitamin|B12|Magnesium/);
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
  it("carries the pill look, stock, the last dose of a course, classes, and what to say aloud", () => {
    const m = med("a", "Augmentin", ["08:00", "20:00"], { end_date: "2027-01-10", stock_count: 3, refill_threshold: 5, pill_shape: "capsule", pill_color: "red" } as Partial<Medicine>);
    const a = planAlarms({
      today: "2027-01-10", now: "07:00", privacy: "full", tests: [], doses: [], medicines: [m],
      classes: [{ id: "c1", owner_id: "o", name: "Yoga", kind: "yoga", days_of_week: [0, 1, 2, 3, 4, 5, 6], start_time: "18:00:00", duration_minutes: 60, location: "Studio 5", instructor: null, remind_minutes_before: 45, active: true, notes: null } as never],
    });
    const morning = a.find((x) => x.id === "dose:2027-01-10:08:00")!.items[0];
    expect(morning).toMatchObject({ shape: "capsule", stock: 3, low: true, last: false });
    expect(morning.color).toMatch(/^#/);
    const evening = a.find((x) => x.id === "dose:2027-01-10:20:00")!;
    expect(evening.items[0].last).toBe(true);
    expect(evening.speak).toBe("Time for your medicine: 1 tablet of Augmentin. Last dose of the course.");
    expect(a.find((x) => x.kind === "class")).toMatchObject({ date: "2027-01-10", time: "17:15", title: "Yoga at 18:00", body: "60 min · Studio 5" });
    expect(a.some((x) => x.date === "2027-01-11" && x.kind === "dose")).toBe(false); // course ended
    const quiet = planAlarms({ today: "2027-01-10", now: "07:00", privacy: "private", tests: [], doses: [], medicines: [m] });
    expect(quiet[0].speak).toBe("Time for your medicine.");
    const many = planAlarms({ today: "2027-01-10", now: "07:00", privacy: "full", tests: [], doses: [], medicines: ["a", "b", "c", "d"].map((x) => med(x, x, ["08:00"])) });
    expect(many[0].speak).toBe("Time for your medicine: 4 medicines.");
  });
});
