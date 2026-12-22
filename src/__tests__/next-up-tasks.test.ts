import { describe, expect, it } from "vitest";
import { withTasks, type NextUpItem } from "@/modules/engagement/rings";

const dose: NextUpItem = { kind: "dose", medicineId: "m", name: "Vitamin D", strength: null, time: "13:00", overdue: false };
const water: NextUpItem = { kind: "water", ml: 500, target: 2000, behind: 400 };
const task = (id: string, start: string | null, minutes = 30) => ({ id, title: id, start, minutes, goal: null });

describe("withTasks", () => {
  it("weaves today's tasks into Next up by time", () => {
    const list = withTasks([dose, water], [task("report", "12:30"), task("gym", "18:00"), task("email", null)], "12:20");
    expect(list.map((x) => (x.kind === "task" ? x.taskId : x.kind))).toEqual(["report", "dose", "water", "gym", "email"]);
  });
  it("marks a timed task overdue once its slot has passed", () => {
    const [first] = withTasks([], [task("call", "09:00", 30)], "10:00");
    expect(first.kind === "task" && first.overdue).toBe(true);
  });
  it("caps the list", () => {
    expect(withTasks([], Array.from({ length: 12 }, (_, i) => task(`t${i}`, null)), "10:00", 8)).toHaveLength(8);
  });
});
