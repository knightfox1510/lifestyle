import { describe, expect, it } from "vitest";
import { detectMeasured, targetWeight } from "@/modules/goals/measured";

describe("detectMeasured: weight", () => {
  it.each([
    ["Lose 6 kg", "lose", 6, false],
    ["lose 6kg by June", "lose", 6, false],
    ["Reach 70 kg", null, 70, true],
    ["Get down to 72.5 kg", null, 72.5, true],
    ["Gain 4 kilos of muscle", "gain", 4, false],
    ["Lose 10 pounds", "lose", 4.5, false],
    ["5 किलो वजन कम करना", "lose", 5, false],
    ["वजन 4 किलो कमी करणे", "lose", 4, false],
  ])("%s", (title, direction, kg, absolute) => {
    expect(detectMeasured(title)).toEqual({ kind: "weight", direction, kg, absolute });
  });
  it("catches weight goals without a number", () => {
    expect(detectMeasured("Lose belly fat")).toMatchObject({ kind: "weight", direction: "lose", kg: null });
    expect(detectMeasured("Lose weight before the wedding")).toMatchObject({ kind: "weight", direction: "lose" });
  });
  it("leaves distances, lifts and shopping alone", () => {
    expect(detectMeasured("Run 5 km without stopping")).toBeNull();
    expect(detectMeasured("Deadlift 100 kg")).toBeNull();
    expect(detectMeasured("Buy a 10 kg bag of rice")).toBeNull();
    expect(detectMeasured("Run a 10K")).toBeNull();
    expect(detectMeasured("Learn a new skill")).toBeNull();
    expect(detectMeasured("Plan a trip we'll remember")).toBeNull();
  });
});

describe("detectMeasured: other targets", () => {
  it("workouts a week", () => {
    expect(detectMeasured("Strength train 3 times a week")).toEqual({ kind: "workouts", perWeek: 3 });
    expect(detectMeasured("Gym 4x a week")).toEqual({ kind: "workouts", perWeek: 4 });
    expect(detectMeasured("Yoga every day")).toEqual({ kind: "workouts", perWeek: 7 });
  });
  it("protein, water and sleep", () => {
    expect(detectMeasured("Eat 120 g protein a day")).toEqual({ kind: "protein", grams: 120 });
    expect(detectMeasured("Drink 3 litres of water")).toEqual({ kind: "water", litres: 3 });
    expect(detectMeasured("Sleep 7 hours, every night")).toEqual({ kind: "sleep", hours: 7 });
  });
});

describe("targetWeight", () => {
  it("works out the target from the latest weight", () => {
    expect(targetWeight({ kind: "weight", direction: "lose", kg: 6, absolute: false }, 82)).toBe(76);
    expect(targetWeight({ kind: "weight", direction: "gain", kg: 4, absolute: false }, 60)).toBe(64);
    expect(targetWeight({ kind: "weight", direction: null, kg: 70, absolute: true }, 82)).toBe(70);
    expect(targetWeight({ kind: "weight", direction: "lose", kg: 6, absolute: false }, null)).toBeNull();
  });
});
