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

describe("localMeal with the verified food list", () => {
  const catalog = [
    { key: "lays_classic", name: "Lay's Classic Salted", aliases: ["lays classic", "lays salted"], category: "chips", brand: "Lay's", servingLabel: "1 small pack (26 g)", servingG: 26, per100: { calories: 536, protein_g: 7, carbs_g: 53, fat_g: 34, fiber_g: 4 } },
    { key: "lays_magic_masala", name: "Lay's India's Magic Masala", aliases: ["lays magic masala", "magic masala"], category: "chips", brand: "Lay's", servingLabel: "1 small pack (26 g)", servingG: 26, per100: { calories: 544, protein_g: 6.9, carbs_g: 52, fat_g: 34.5, fiber_g: 3.5 } },
    { key: "dominos_farmhouse_reg", name: "Domino's Farmhouse Pizza (regular)", aliases: ["farmhouse pizza"], category: "fast_food", brand: "Domino's", servingLabel: "1 regular pizza (4 slices)", servingG: 360, per100: { calories: 230, protein_g: 9, carbs_g: 30, fat_g: 8, fiber_g: 2 } },
  ];
  it("logs listed foods by name, alias and pack count", () => {
    const r = localMeal("2 packets lays classic", catalog);
    expect(r?.[0]).toMatchObject({ catalog_key: "lays_classic", dish_servings: 2 });
    expect(Math.round(r![0].estimate.calories)).toBe(279);
    expect(localMeal("1 farmhouse pizza and 1 magic masala", catalog)?.map((i) => i.catalog_key)).toEqual(["dominos_farmhouse_reg", "lays_magic_masala"]);
  });
  it("asks the AI when a brand alone could be several products", () => {
    expect(localMeal("1 packet lays", catalog)).toBeNull();
  });
  it("the hand-checked built-in dishes win a tie", () => {
    const dup = [{ ...catalog[0], key: "samosa_x", name: "Samosa", aliases: [] }];
    expect(localMeal("1 samosa", dup)?.[0].dish_key).toBe("samosa");
  });
});
