import { describe, expect, it } from "vitest";
import { localMeal, matchFood, parsePart } from "./local-meal";
import { EVAL_MEALS as MEALS } from "./eval-meals";


describe("localMeal", () => {
  const results = MEALS.map(([text, min, max]) => {
    const items = localMeal(text);
    const kcal = items ? items.reduce((a, i) => a + i.estimate.calories, 0) : null;
    return { text, min, max, items, kcal };
  });

  it("lands every meal it handles inside the reference range", () => {
    const wrong = results.filter((r) => r.kcal !== null && (r.kcal < r.min || r.kcal > r.max)).map((r) => `${r.text}: ${r.kcal} (want ${r.min}–${r.max})`);
    expect(wrong).toEqual([]);
  });

  it("handles a good share of everyday meals without AI", () => {
    const handled = results.filter((r) => r.items).length;
    // Printed for the record; the floor guards against the parser silently getting stricter.
    console.log(`local: ${handled}/${results.length}:`, results.filter((r) => r.items).map((r) => r.text).join(" | "));
    expect(handled).toBeGreaterThanOrEqual(10);
  });

  it("sends anything unclear to the AI", () => {
    for (const t of ["2 rotis and a bowl of something", "dal", "milk", "half of my partner's pizza", "1 large banana", "leftover rajma", "big plate biryani from the hotel"]) {
      expect(localMeal(t), t).toBeNull();
    }
  });

  it("reads amounts and units", () => {
    expect(parsePart("a katori of toor dal")).toMatchObject({ amount: 1, unit: "katori", name: "toor dal" });
    expect(parsePart("200g curd")).toMatchObject({ amount: 200, unit: "g", name: "curd" });
    expect(parsePart("half a katori rice")).toMatchObject({ amount: 0.5, unit: "katori" });
    expect(parsePart("1/2 cup oats")).toMatchObject({ amount: 0.5, unit: "cup", name: "oats" });
    expect(matchFood("rotis")?.kind).toBe("dish");
    expect(matchFood("dal")).toBeNull();
  });
});
