import { describe, expect, it } from "vitest";
import { groupOf, sessionGrid, weekSessions } from "@/modules/fitness/week";
import type { FitnessClass } from "@/lib/types";

const yoga = { id: "c1", owner_id: "u", name: "Yoga", kind: "yoga", days_of_week: [1, 3], start_time: "07:00", duration_minutes: 60, active: true } as unknown as FitnessClass;
const week = ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06", "2026-03-07", "2026-03-08"]; // Mon..Sun

describe("training week", () => {
  it("groups workout kinds", () => {
    expect([groupOf("gym"), groupOf("run"), groupOf("pilates"), groupOf("sport")]).toEqual(["strength", "cardio", "mobility", "sport"]);
  });
  it("marks classes done, missed or planned and adds lift days", () => {
    const days = weekSessions({ week, today: "2026-03-04", classes: [yoga], logs: [], liftDays: new Set(["2026-03-03"]) });
    expect(days[0].map((s) => s.state)).toEqual(["missed"]);
    expect(days[1].map((s) => s.title)).toEqual(["Lift"]);
    expect(days[2].map((s) => s.state)).toEqual(["planned"]);
    const done = weekSessions({ week, today: "2026-03-04", classes: [yoga], logs: [{ id: "l", performed_on: "2026-03-02", class_id: "c1", kind: "yoga", title: "Yoga", status: "done", duration_minutes: 60 }], liftDays: new Set() });
    expect(done[0][0].state).toBe("done");
  });
  it("counts sessions per group per week, lift days as strength unless a gym session was logged", () => {
    const g = sessionGrid({ weeks: ["2026-02-23", "2026-03-02"], logs: [{ performed_on: "2026-03-03", kind: "gym", status: "done" }, { performed_on: "2026-03-04", kind: "run", status: "done" }, { performed_on: "2026-02-24", kind: "yoga", status: "skipped" }], liftDays: new Set(["2026-03-03", "2026-02-25"]) });
    expect(g.strength).toEqual([1, 1]);
    expect(g.cardio).toEqual([0, 1]);
    expect(g.mobility).toEqual([0, 0]);
  });
});
