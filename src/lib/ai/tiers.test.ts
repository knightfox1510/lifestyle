import { describe, expect, it } from "vitest";
import { chainFor, cleanTierModels, effectiveChoice, tierFor } from "./tiers";
import { FEATURES } from "./profile";

describe("AI tiers", () => {
  it("puts every feature in a tier: health ones are the deep ones", () => {
    expect(tierFor("food_estimate", FEATURES.food_estimate)).toBe("everyday");
    expect(tierFor("week_plan", FEATURES.week_plan)).toBe("planning");
    expect(tierFor("coach", FEATURES.coach)).toBe("health");
  });
  it("auto keeps the per-feature pick", () => {
    expect(chainFor({ choice: "auto", profile: FEATURES.food_label, legacyBest: false })[0]).toMatch(/lite/);
    expect(chainFor({ choice: "auto", profile: FEATURES.food_estimate, legacyBest: true })[0]).toBe("gemini-flash-latest");
    expect(chainFor({ choice: "auto", profile: FEATURES.coach, legacyBest: true })[0]).toMatch(/pro/);
  });
  it("a chosen model applies to the whole tier, with a lighter fallback", () => {
    expect(chainFor({ choice: "lite", profile: FEATURES.food_estimate, legacyBest: false })).toEqual(["gemini-flash-lite-latest", "gemini-flash-latest"]);
    expect(chainFor({ choice: "pro", profile: FEATURES.food_estimate, legacyBest: false })).toEqual(["gemini-pro-latest", "gemini-flash-latest"]);
    expect(chainFor({ choice: "pro", profile: FEATURES.coach, legacyBest: false, override: "gemini-x" })[0]).toBe("gemini-x");
  });
  it("own key: the household's choice; app key: the admin's", () => {
    expect(effectiveChoice("everyday", { ownKey: true, household: { everyday: "pro" }, app: { everyday: "lite" } })).toBe("pro");
    expect(effectiveChoice("everyday", { ownKey: false, household: { everyday: "pro" }, app: { everyday: "lite" } })).toBe("lite");
    expect(cleanTierModels({ everyday: "lite", health: "nope", x: "pro" })).toEqual({ everyday: "lite" });
  });
});
