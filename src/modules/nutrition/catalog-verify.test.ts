import { describe, expect, it } from "vitest";
import { agree, energyAddsUp, fromIngredients, offConsensus, verifyEntry } from "./catalog-verify";

describe("food list checks", () => {
  it("computes a dish from its ingredients per 100 g cooked", () => {
    const r = fromIngredients([{ staple_key: "atta", grams: 30 }, { staple_key: "ghee", grams: 3 }], 40);
    expect(r.coverage).toBe(1);
    expect(r.per100.calories).toBeGreaterThan(250);
    expect(r.per100.calories).toBeLessThan(350);
  });
  it("macros must add up", () => {
    expect(energyAddsUp({ calories: 536, protein_g: 7, carbs_g: 53, fat_g: 34 })).toBe(true);
    expect(energyAddsUp({ calories: 200, protein_g: 7, carbs_g: 53, fat_g: 34 })).toBe(false);
  });
  it("two estimates must agree", () => {
    expect(agree({ calories: 536, protein_g: 7, carbs_g: 53, fat_g: 34 }, { calories: 520, protein_g: 6.5, carbs_g: 55, fat_g: 33 })).toBeNull();
    expect(agree({ calories: 536, protein_g: 7, carbs_g: 53, fat_g: 34 }, { calories: 380, protein_g: 6.5, carbs_g: 55, fat_g: 18 })).toMatch(/calories/);
  });
  it("chips: two agreeing estimates in range are verified; a wild one is flagged", () => {
    const ok = verifyEntry({ kind: "chips", servingG: 26, direct: { calories: 536, protein_g: 7, carbs_g: 53, fat_g: 34 }, second: { calories: 545, protein_g: 6.8, carbs_g: 52, fat_g: 35 } });
    expect(ok.status).toBe("verified");
    expect(ok.method).toBe("two estimates");
    const bad = verifyEntry({ kind: "chips", servingG: 26, direct: { calories: 150, protein_g: 2, carbs_g: 20, fat_g: 7 }, second: { calories: 155, protein_g: 2, carbs_g: 21, fat_g: 7 } });
    expect(bad.status).toBe("flagged");
    expect(bad.reasons.join()).toMatch(/unusual for chips/);
  });
  it("no second check means review", () => {
    expect(verifyEntry({ kind: "dish", servingG: 200, direct: { calories: 120, protein_g: 5, carbs_g: 15, fat_g: 4.5 } }).status).toBe("flagged");
  });
});

describe("offConsensus (Open Food Facts labels)", () => {
  const lays = [
    { product_name: "Lays Classics Salted 20rs", brands: "Lay's", nutriments: { "energy-kcal_100g": 554, proteins_100g: 7, carbohydrates_100g: 51.7, fat_100g: 35.5 } },
    { product_name: "Classic Salted", brands: "Lay's", nutriments: { "energy-kcal_100g": 500, proteins_100g: 7, carbohydrates_100g: 54, fat_100g: 34 } },
    { product_name: "classic salted chips", brands: "Lay's", nutriments: { "energy-kcal_100g": 100, proteins_100g: 1.25, carbohydrates_100g: 9.4, fat_100g: 6.25 } },
    { product_name: "Magic Masala", brands: "Lay's", nutriments: { "energy-kcal_100g": 540, proteins_100g: 6.8, carbohydrates_100g: 53, fat_100g: 34 } },
    { product_name: "Classic Salted", brands: "Bingo", nutriments: { "energy-kcal_100g": 530, proteins_100g: 6, carbohydrates_100g: 55, fat_100g: 32 } },
  ];
  it("keeps same-brand, same-product labels that pass the checks, and averages the agreeing ones", () => {
    const r = offConsensus(lays, { name: "Lay's Classic Salted", brand: "Lay's", kind: "chips" });
    expect(r?.count).toBe(2);
    expect(r?.per100.calories).toBe(527);
  });
  it("drops slips (a per-serving value typed as per 100 g) and other flavours or brands", () => {
    expect(offConsensus([lays[2], lays[3], lays[4]], { name: "Lay's Classic Salted", brand: "Lay's", kind: "chips" })).toBeNull();
  });
});
