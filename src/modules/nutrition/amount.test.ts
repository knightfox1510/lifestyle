import { describe, expect, it } from "vitest";
import { amountText, convert, entryMeasure, oddAmount, parseQuantity, quantityText, withKatori } from "./amount";
import { servingUnit, unitsFor } from "./measures";

describe("measures that suit the food", () => {
  const keys = (o: Parameters<typeof unitsFor>[0]) => unitsFor(o).map((u) => u.key);
  it("offers only what makes sense", () => {
    expect(keys({ stapleKey: "walnuts" })).toEqual(["piece", "g"]);
    expect(keys({ stapleKey: "milk_toned" })).toEqual(["glass", "cup", "tbsp", "g", "ml"]);
    expect(keys({ stapleKey: "ghee" })).toEqual(["tsp", "tbsp", "g", "ml"]);
    expect(keys({ stapleKey: "poha" })).toEqual(["katori", "cup", "tbsp", "g"]);
    expect(keys({ servingG: 70, servingLabel: "1 bhakri" })).toEqual(["serving", "g"]);
  });
  it("names a serving after its label", () => {
    expect(servingUnit(70, "1 bhakri")).toMatchObject({ key: "serving", label: "bhakri", grams: 70 });
    expect(servingUnit(80, "2 idlis")).toMatchObject({ label: "idli", grams: 40 });
    expect(servingUnit(150, "1 katori (150 g)")).toMatchObject({ key: "katori", grams: 150 });
    expect(servingUnit(100, null)).toMatchObject({ key: "serving", label: "serving" });
  });
});

describe("amounts", () => {
  it("writes and converts them", () => {
    expect(amountText(1.5)).toBe("1½");
    expect(amountText(0.5)).toBe("½");
    expect(quantityText(1.5, { key: "serving", label: "bhakri" })).toBe("1½ bhakri");
    expect(quantityText(120, { key: "g", label: "grams" })).toBe("120 g");
    expect(convert(105, { key: "serving", grams: 70 })).toBe(1.5);
    expect(oddAmount(350, { key: "piece", grams: 50 })).toBe(true);
    expect(oddAmount(350, { key: "g", grams: 1 })).toBe(false);
    expect(withKatori([{ key: "katori", grams: 150 }], 250)[0].grams).toBe(250);
  });
  it("reads an older entry's quantity", () => {
    expect(parseQuantity("0.5 guava")).toEqual({ n: 0.5, word: "guava" });
    expect(parseQuantity("2 rotis")).toEqual({ n: 2, word: "rotis" });
    expect(parseQuantity("a little")).toBeNull();
    expect(entryMeasure({ grams: 50, quantity: "0.5 guava" })).toMatchObject({ unit: "own", amount: 0.5, units: [{ label: "guava", grams: 100 }, { key: "g" }] });
    expect(entryMeasure({ grams: 80, quantity: "80 g" }).unit).toBe("g");
    expect(entryMeasure({ grams: null, quantity: null })).toMatchObject({ unit: "portion", amount: 1, base: 1 });
  });
  it("keeps the stored measure, even after the grams changed some other way", () => {
    const measure = { unit: "serving", amount: 1, units: [{ key: "serving", label: "bhakri", grams: 70 }] };
    expect(entryMeasure({ grams: 70, quantity: "1 bhakri", measure }).amount).toBe(1);
    expect(entryMeasure({ grams: 140, quantity: "1 bhakri, 200% portion", measure }).amount).toBe(2);
  });
});
