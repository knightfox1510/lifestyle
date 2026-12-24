import { describe, expect, it } from "vitest";
import { DRINKS, DRINK_BY_ID, alcoholFromCalories, drinkInText, drinkTotals, searchDrinks, servingsFor } from "@/modules/alcohol/drinks";
import { alcoholEffects, hoursToClear, interactingMedicines, weekBand } from "@/modules/alcohol/effects";

describe("drinks", () => {
  it("has types and brands from India and abroad, with sensible strengths", () => {
    expect(DRINKS.length).toBeGreaterThan(180);
    for (const d of DRINKS) {
      expect(d.abv).toBeGreaterThanOrEqual(0);
      expect(d.abv).toBeLessThan(60);
      expect(d.kcal100).toBeGreaterThanOrEqual(0);
      expect(servingsFor(d).length).toBeGreaterThan(0);
    }
    for (const id of ["kingfisher_strong", "old_monk", "mcdowell_s_no_1", "sula_shiraz", "cashew_feni", "traditional_mead", "bira_91_white"]) expect(DRINK_BY_ID.has(id), id).toBe(true);
  });
  it("works out alcohol, standard drinks and empty calories, mixer included", () => {
    const monk = DRINK_BY_ID.get("old_monk")!;
    expect(drinkTotals({ ml: 60, abv: monk.abv, kcal100: monk.kcal100 })).toMatchObject({ alcoholG: 20.3, standardDrinks: 2 });
    const withCola = drinkTotals({ ml: 60, abv: monk.abv, kcal100: monk.kcal100, mixer: "cola" });
    expect(withCola.kcal).toBeGreaterThan(drinkTotals({ ml: 60, abv: monk.abv, kcal100: monk.kcal100 }).kcal + 50);
    const kf = DRINK_BY_ID.get("kingfisher_strong")!;
    const big = drinkTotals({ ml: 650, abv: kf.abv, kcal100: kf.kcal100 });
    expect(big.alcoholG).toBeCloseTo(41, 0);
    expect(big.kcal).toBeGreaterThan(380);
    expect(drinkTotals({ ml: 330, abv: 4.8, kcal100: 40, count: 3 }).totalMl).toBe(990);
  });
  it("finds a drink by nickname or in a food entry's words", () => {
    expect(searchDrinks("om")[0]?.name).toBe("Old Monk");
    expect(drinkInText("2 large pegs Old Monk with coke")?.name).toBe("Old Monk");
    expect(drinkInText("Kingfisher Strong 650 ml")?.name).toBe("Kingfisher Strong");
    expect(drinkInText("glass of red wine")?.name).toBe("Red wine");
    expect(drinkInText("dal rice and roti")).toBeNull();
    expect(alcoholFromCalories(DRINK_BY_ID.get("red_wine")!, 129)).toBeCloseTo(16, 0);
  });
});

describe("effects", () => {
  it("clears at about 0.1 g per kg an hour", () => {
    expect(hoursToClear(28, 70)).toBe(4);
    expect(hoursToClear(28, null)).toBe(4);
  });
  it("bands the week against low-risk guidance", () => {
    expect(weekBand(0, 0)).toBe("none");
    expect(weekBand(60, 30)).toBe("low");
    expect(weekBand(60, 50)).toBe("over_day");
    expect(weekBand(120, 30)).toBe("over_week");
  });
  it("flags medicines that don't mix", () => {
    expect(interactingMedicines([{ name: "Flagyl 400", ingredients: "Metronidazole" }, { name: "Vitamin D3" }])).toEqual([{ name: "Flagyl 400", why: expect.stringContaining("severe") }]);
  });
  it("says what tonight's drinks mean for the rest of the day, only for what you track", () => {
    const n = alcoholEffects({ todayG: 30, todayKcal: 280, weightKg: 75, medicines: [{ name: "Dolo 650" }], trainedRecently: true, bladderOn: false, sleepTracked: true });
    const keys = n.map((x) => x.key);
    expect(keys).toEqual(expect.arrayContaining(["drive", "med_Dolo 650", "food", "water", "sleep", "recovery"]));
    expect(keys).not.toContain("bladder");
    expect(alcoholEffects({ todayG: 0, todayKcal: 0, weightKg: null, medicines: [], trainedRecently: false, bladderOn: true, sleepTracked: false })).toEqual([]);
  });
});
