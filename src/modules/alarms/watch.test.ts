import { describe, expect, it } from "vitest";
import type { Medicine } from "@/lib/types";
import { planAlarms } from "./plan";
import { watchAlarms, type Watch } from "./watch";

const med = (id: string, name: string, times: string[]): Medicine => ({
  id, owner_id: "o", created_by: "o", household_id: "h", name, strength: null, form: "tablet", dose_amount: 1, dose_unit: "tablet", instructions: null,
  times, days_of_week: null, start_date: "2027-01-01", end_date: null, stock_count: null, refill_threshold: null, reason: null, prescribed_by: null, active: true, include_in_ai: true,
});
const plan = (doses: { medicine_id: string; scheduled_date: string; scheduled_time: string }[] = []) =>
  planAlarms({
    today: "2027-01-10", now: "00:00", privacy: "full", doses,
    medicines: [med("thy", "Thyronorm", ["08:00"]), med("met", "Metformin", ["08:00", "21:00"])],
    supplements: [{ id: "d3", name: "Vitamin D3", dose: "60,000 IU", time: "08:00", dueOn: ["2027-01-10"] }],
    tests: [{ id: "t1", owner_id: "o", created_by: "o", title: "HbA1c", kind: "blood", due_on: "2027-01-11", due_time: "08:00", place: null, fasting: true, repeat_months: null, notes: null, last_done_on: null, include_in_ai: true }],
  });
const run = (watches: Watch[], now = "07:00", doses = [] as { medicine_id: string; scheduled_date: string; scheduled_time: string }[], canLog = true) =>
  watchAlarms({ planned: plan(doses), watches, ownerId: "riya", ownerName: "Riya", today: "2027-01-10", now, canLog: () => canLog });

describe("family alerts on chosen items", () => {
  it("rings with the owner, only for the chosen medicine, and Taken logs it for them", () => {
    const a = run([{ item_kind: "medicine", item_id: "thy", mode: "ring_with", after_min: 30 }]);
    const today = a.find((x) => x.date === "2027-01-10")!;
    expect([today.time, today.kind, today.title]).toEqual(["08:00", "dose", "Thyronorm (for Riya)"]);
    expect(today.items.map((i) => [i.label, i.ownerId])).toEqual([["Thyronorm", "riya"]]);
  });
  it("if late: rings after the wait, and not at all once it's marked", () => {
    const w: Watch[] = [{ item_kind: "medicine", item_id: "thy", mode: "if_late", after_min: 30 }];
    const a = run(w, "08:10");
    expect(a.find((x) => x.date === "2027-01-10")?.time).toBe("08:30");
    expect(a[0].title).toBe("Riya hasn't marked Thyronorm yet");
    expect(run(w, "08:10", [{ medicine_id: "thy", scheduled_date: "2027-01-10", scheduled_time: "08:00" }]).some((x) => x.date === "2027-01-10")).toBe(false);
    // Already past the wait: nothing for today.
    expect(run(w, "08:45").some((x) => x.date === "2027-01-10")).toBe(false);
  });
  it("supplements and tests too; someone who can't log gets a plain heads-up", () => {
    const a = run([{ item_kind: "supplement", item_id: "d3", mode: "ring_with", after_min: 30 }, { item_kind: "test", item_id: "t1", mode: "ring_with", after_min: 30 }], "07:00", [], false);
    const supp = a.find((x) => x.id.endsWith("supp:2027-01-10:08:00"))!;
    expect([supp.kind, supp.items.length, supp.title]).toEqual(["family", 0, "Vitamin D3 (for Riya)"]);
    expect(a.filter((x) => x.id.includes(":fast:t1:") || x.id.includes(":leave:t1:")).map((x) => x.kind).sort()).toEqual(["fast", "leave"]);
  });
  it("two watched medicines at one time ring once", () => {
    const a = run([{ item_kind: "medicine", item_id: "thy", mode: "ring_with", after_min: 30 }, { item_kind: "medicine", item_id: "met", mode: "ring_with", after_min: 30 }]);
    const eight = a.filter((x) => x.date === "2027-01-10" && x.time === "08:00");
    expect(eight).toHaveLength(1);
    expect(eight[0].items.map((i) => i.label).sort()).toEqual(["Metformin", "Thyronorm"]);
  });
});
