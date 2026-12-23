import { describe, expect, it } from "vitest";
import { agree, energyAddsUp, fromIngredients, verifyEntry } from "./catalog-verify";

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
