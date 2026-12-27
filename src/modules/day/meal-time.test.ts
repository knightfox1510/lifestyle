import { describe, expect, it } from "vitest";
import { hhmm, lateMealAt, usualTime } from "./meal-time";

const h = (x: number, m = 0) => x * 60 + m;

describe("late meal logs", () => {
  it("your usual time is the middle of past logs inside the meal's window", () => {
    expect(usualTime([h(8), h(8, 30), h(9), h(14)], "breakfast")).toBe(h(8, 30));
    expect(usualTime([h(8), h(9)], "breakfast")).toBeNull(); // too few
  });
  it("breakfast logged at 11:40 goes back to your usual time; on time stays", () => {
    expect(lateMealAt("breakfast", h(11, 40), h(8, 15))).toBe(h(8, 15));
    expect(lateMealAt("breakfast", h(11, 40), null)).toBe(h(8, 30));
    expect(lateMealAt("breakfast", h(9, 10), h(8, 15))).toBeNull();
    expect(lateMealAt("lunch", h(16, 10), null)).toBeNull(); // within half an hour of its window
    expect(lateMealAt("lunch", h(17), null)).toBe(h(13, 15));
    expect(lateMealAt("dinner", h(23, 30), null)).toBeNull(); // a late dinner is a late dinner
    expect(hhmm(h(8, 5))).toBe("08:05");
  });
});
