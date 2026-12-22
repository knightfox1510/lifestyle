import { describe, expect, it } from "vitest";
import { proteinIdeas } from "./protein-ideas";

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
  it("says nothing for a small gap", () => {
    expect(proteinIdeas([], 6)).toEqual([]);
  });
});
