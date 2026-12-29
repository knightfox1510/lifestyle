import { expect, it } from "vitest";
import { treadmillKcal, treadmillKind, treadmillKm, treadmillMinutes } from "./treadmill";

const s = [{ minutes: 5, speed: 5, incline: 0 }, { minutes: 20, speed: 6, incline: 8 }];

it("adds up minutes and distance", () => {
  expect(treadmillMinutes(s)).toBe(25);
  expect(treadmillKm(s)).toBe(2.42);
});

it("estimates more calories for incline, and none without a weight", () => {
  expect(treadmillKcal(s, 80)).toBe(247);
  expect(treadmillKcal([{ minutes: 20, speed: 6, incline: 0 }], 80)!).toBeLessThan(treadmillKcal([{ minutes: 20, speed: 6, incline: 8 }], 80)!);
  expect(treadmillKcal(s, null)).toBeNull();
});

it("is a run once any part is fast enough", () => {
  expect(treadmillKind(s)).toBe("walk");
  expect(treadmillKind([...s, { minutes: 2, speed: 9, incline: 0 }])).toBe("run");
});
