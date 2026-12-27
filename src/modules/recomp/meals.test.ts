import { describe, expect, it } from "vitest";
import { MEALS, dayMeals, dietOn, suits, topUp, type Cuisine, type Meal } from "./meals";

describe("plan meals", () => {
  it("a day adds up close to the targets, with variety from day to day", () => {
    const d = dayMeals({ kcal: 2050, protein: 130, diet: "eggetarian", cuisines: ["north"], date: "2027-01-04" });
    expect(d.slots.map((s) => s.state)).toEqual(["planned", "planned", "planned", "planned"]);
    // With the extras, the day lands close to both targets.
    expect(Math.abs(d.planned.kcal - 2050)).toBeLessThan(180);
    expect(d.planned.protein).toBeGreaterThanOrEqual(115);
    const days = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"].map((date) => dayMeals({ kcal: 2050, protein: 130, diet: "eggetarian", cuisines: ["north"], date }).slots.map((s) => s.meal!.id).join());
    expect(new Set(days).size).toBeGreaterThan(1);
  });
  it("keeps to the diet: vegan, Jain, vegetarian never get eggs or meat", () => {
    for (const diet of ["vegan", "jain", "vegetarian"] as const) {
      const d = dayMeals({ kcal: 1800, protein: 100, diet, cuisines: [], date: "2027-01-04" });
      for (const s of d.slots) {
        expect(suits(s.meal!, diet)).toBe(true);
        for (const a of s.alternatives) expect(suits(a, diet)).toBe(true);
      }
    }
    expect(MEALS.filter((x) => suits(x, "jain")).every((x) => x.level === "veg" || x.level === "vegan")).toBe(true);
  });
  it("swaps are similar meals for the same slot, and a chosen swap sticks", () => {
    const d = dayMeals({ kcal: 2050, protein: 130, diet: "any", cuisines: [], date: "2027-01-04" });
    const lunch = d.slots[1];
    expect(lunch.alternatives.length).toBeGreaterThan(2);
    for (const a of lunch.alternatives.slice(0, 3)) expect(Math.abs(a.kcal - lunch.budget)).toBeLessThan(200);
    const pick = lunch.alternatives[0].id;
    expect(dayMeals({ kcal: 2050, protein: 130, diet: "any", cuisines: [], date: "2027-01-04", picks: { lunch: pick } }).slots[1].meal!.id).toBe(pick);
  });
  it("what was logged counts as it is, and the meals still to come share what's left", () => {
    // A heavy breakfast: lunch, snack and dinner come down.
    const normal = dayMeals({ kcal: 2000, protein: 120, diet: "vegetarian", cuisines: [], date: "2027-01-04" });
    const heavy = dayMeals({ kcal: 2000, protein: 120, diet: "vegetarian", cuisines: [], date: "2027-01-04", eaten: { breakfast: { kcal: 900, protein: 15 } } });
    expect(heavy.slots[0].state).toBe("eaten");
    expect(heavy.slots[1].budget).toBeLessThan(normal.slots[1].budget);
    expect(heavy.slots[3].budget).toBeLessThan(normal.slots[3].budget);
  });
  it("eating out leaves dinner to the restaurant and plans lighter meals before", () => {
    const d = dayMeals({ kcal: 2000, protein: 120, diet: "any", cuisines: [], date: "2027-01-04", eatingOut: true });
    expect(d.slots[3].state).toBe("out");
    expect(d.slots[3].budget).toBe(760);
    expect(d.slots[0].budget + d.slots[1].budget + d.slots[2].budget).toBeLessThanOrEqual(1240);
  });
  it("extras close a gap: protein first, never past the calories by much", () => {
    const x = topUp(400, 40, "vegetarian");
    expect(x.length).toBeGreaterThan(0);
    expect(x.reduce((a, y) => a + y.protein, 0)).toBeGreaterThanOrEqual(30);
    expect(x.reduce((a, y) => a + y.kcal, 0)).toBeLessThanOrEqual(460);
    expect(x.every((y) => y.level !== "egg" && y.level !== "nonveg")).toBe(true);
    expect(topUp(60, 5, "any")).toEqual([]);
  });
  it("on a training day the snack leans to quick protein", () => {
    const d = dayMeals({ kcal: 2050, protein: 130, diet: "vegetarian", cuisines: [], date: "2027-01-04", training: true });
    expect(d.slots[2].meal!.protein).toBeGreaterThanOrEqual(12);
  });
});

describe("food rules by day", () => {
  const base = { kcal: 1900, protein: 130, cuisines: [] as Cuisine[], date: "2027-01-05" };
  const ids = (d: ReturnType<typeof dayMeals>) => [...d.slots.map((s) => s.meal), ...d.extras].filter(Boolean) as Meal[];
  it("a no-non-veg day has no meat, fish or eggs, whatever the usual diet", () => {
    for (const date of ["2027-01-05", "2027-01-06", "2027-01-07"]) {
      const d = dayMeals({ ...base, date, diet: "non_vegetarian", rule: "veg" });
      for (const x of ids(d)) expect(["vegan", "veg"]).toContain(x.level);
    }
    expect(dietOn("eggetarian", "veg")).toBe("vegetarian");
    expect(dietOn("vegan", "veg")).toBe("vegan");
    expect(dietOn("eggetarian", null)).toBe("eggetarian");
  });
  it("a fasting day only uses vrat foods", () => {
    const d = dayMeals({ ...base, diet: "eggetarian", rule: "fast" });
    for (const x of ids(d)) expect(x.fast).toBe(true);
    expect(d.slots.every((s) => s.meal)).toBe(true);
  });
  it("drinks come out of the meals, not the protein", () => {
    const plain = dayMeals({ ...base, diet: "vegetarian" });
    const drinks = dayMeals({ ...base, diet: "vegetarian", drinks: 2 });
    expect(drinks.drinksKcal).toBe(300);
    const budget = (d: typeof plain) => d.slots.reduce((a, s) => a + s.budget, 0);
    expect(budget(plain) - budget(drinks)).toBeGreaterThanOrEqual(290);
  });
});
