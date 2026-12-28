import { expect, it } from "vitest";
import { daySchedule } from "@/modules/recomp/schedule";
import { dueDayReminders } from "./day-plan";

const h = (x: number, m = 0) => x * 60 + m;
const items = daySchedule({ busy: [], now: 0, bed: h(1, 30), time: "evening", workout: { title: "Gym", minutes: 45, gym: true }, stepsTarget: 6000 });
const due = (now: number, more: { trained?: boolean; stepsDone?: boolean } = {}) => dueDayReminders({ items, now, window: 5, trained: false, stepsDone: false, ...more });

it("reminds for each walk at its time, unless the steps are done", () => {
  const walk = items.find((x) => x.kind === "walk")!;
  expect(due(walk.at)).toMatchObject([{ key: "walk:1", kind: "walk" }]);
  expect(due(walk.at + 5)).toEqual([]);
  expect(due(walk.at, { stepsDone: true })).toEqual([]);
});

it("reminds 15 minutes before the session and 30 before a bedtime past midnight", () => {
  const gym = items.find((x) => x.kind === "workout")!;
  expect(due(gym.at - 15).map((x) => x.kind)).toContain("workout");
  expect(due(gym.at - 15, { trained: true }).map((x) => x.kind)).not.toContain("workout");
  expect(due(h(1))).toMatchObject([{ kind: "bed" }]);
});
