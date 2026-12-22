import { describe, expect, it } from "vitest";
import { currentPacks, hiddenFor } from "./packs";

const ALL = ["water", "checkin", "body_recomp", "food_diary", "fitness", "wearables", "habits", "medicines", "groceries", "goals", "journal", "child", "travel"];

describe("starter packs", () => {
  it("keeps the packs' features and the basics, and hides the rest", () => {
    expect(hiddenFor(["fitness"], ALL)).toEqual(["medicines", "groceries", "goals", "journal", "child", "travel"]);
    expect(hiddenFor(["fitness", "plan"], ALL)).toEqual(["medicines", "groceries", "child", "travel"]);
    expect(hiddenFor([], ALL)).not.toContain("water");
  });
  it("knows which packs are fully showing", () => {
    expect(currentPacks(new Set(hiddenFor(["fitness"], ALL)), ALL)).toEqual(["fitness"]);
    expect(currentPacks(new Set(), ALL)).toEqual(["fitness", "health", "home", "plan", "family"]);
  });
});
