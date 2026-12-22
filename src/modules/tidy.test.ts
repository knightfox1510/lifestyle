import { describe, expect, it } from "vitest";
import { featureFor, staleFeatures, suggestFeature } from "./tidy";

const T = "2026-12-22";
const S = { mealPlanThisWeek: false, bodyGoal: false, liftsLogged: false, groceriesUsed: false, tasksOpen: 0 };

describe("tidying", () => {
  it("knows which feature a page belongs to", () => {
    const hrefs = [{ key: "body_recomp", href: "/body" }, { key: "food_diary", href: "/food" }, { key: "recipes", href: "/food/recipes" }];
    expect(featureFor("/body/strength", hrefs)).toBe("body_recomp");
    expect(featureFor("/food/recipes/12", hrefs)).toBe("recipes");
    expect(featureFor("/bodyguard", hrefs)).toBeNull();
  });
  it("offers to hide features not opened in 30 days, once there's that much history", () => {
    const visits = { recipes: "2026-10-01", body_recomp: "2026-12-20", water: "2026-01-01" };
    expect(staleFeatures(["recipes", "body_recomp", "water", "travel"], visits, "2026-09-01", T)).toEqual(["travel", "recipes"]);
    expect(staleFeatures(["recipes"], visits, "2026-12-01", T)).toEqual([]);
    expect(staleFeatures(["recipes"], visits, null, T)).toEqual([]);
  });
  it("suggests a hidden feature when what you do calls for it, unless you said not now", () => {
    expect(suggestFeature(["fitness"], ["fitness"], { ...S, bodyGoal: true }, [])?.key).toBe("fitness");
    expect(suggestFeature(["fitness"], ["fitness"], { ...S, bodyGoal: true }, ["fitness"])).toBeNull();
    expect(suggestFeature(["fitness"], [], { ...S, bodyGoal: true }, [])).toBeNull();
    expect(suggestFeature([], ["fitness"], { ...S, bodyGoal: true }, [])).toBeNull();
  });
});
