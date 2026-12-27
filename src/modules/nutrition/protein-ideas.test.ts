import { describe, expect, it } from "vitest";
import { kindOfFood, proteinIdeas } from "./protein-ideas";

const e = (description: string, protein_g: number, calories: number) => ({ description, protein_g, calories });

describe("protein gap ideas", () => {
  it("starts with your own repeat foods that carry real protein", () => {
    const h = [e("Paneer tikka", 22, 320), e("paneer tikka", 20, 300), e("Masala dosa", 8, 400), e("Masala dosa", 8, 400), e("Protein shake", 25, 130)];
    const ideas = proteinIdeas(h, 40, "vegetarian");
    expect(ideas[0]).toMatchObject({ name: "Paneer tikka", protein: 21, yours: true });
    expect(ideas.some((i) => i.name === "Protein shake")).toBe(false); // only once
    expect(ideas).toHaveLength(3);
  });
  it("fills in staples that fit the diet", () => {
    const veg = proteinIdeas([], 30, "vegetarian").map((i) => i.name).join(" ");
    expect(veg).not.toMatch(/egg|fish|chicken/i);
    expect(proteinIdeas([], 30, "vegan").every((i) => !/paneer|yogurt|whey/i.test(i.name))).toBe(true);
    expect(proteinIdeas([], 30, "any").length).toBe(3);
  });
  it("leaves out your own foods that don't suit your diet", () => {
    const h = [e("Chicken curry, 2 rotis, salad", 37, 650), e("Chicken curry, 2 rotis, salad", 37, 650), e("Egg bhurji", 18, 280), e("Egg bhurji", 18, 280)];
    const egg = proteinIdeas(h, 40, "eggetarian").map((i) => i.name);
    expect(egg).toContain("Egg bhurji");
    expect(egg.join(" ")).not.toMatch(/chicken/i);
    expect(proteinIdeas(h, 40, "vegetarian").map((i) => i.name).join(" ")).not.toMatch(/chicken|egg/i);
    expect([kindOfFood("Fish fry"), kindOfFood("Masala omelette"), kindOfFood("Eggplant bharta"), kindOfFood("Mutton keema")]).toEqual(["fish", "egg", "veg", "meat"]);
  });
  it("says nothing for a small gap", () => {
    expect(proteinIdeas([], 6)).toEqual([]);
  });
});
