import { describe, expect, it } from "vitest";
import { byHeader, parseCsv, parseIfct, parseIndb, parseOff, parseSheet, rankLibrary } from "./library";

describe("public food databases", () => {
  it("reads an INDB recipe, with the serving's weight from its calories", () => {
    const r = parseIndb({ food_code: "ASC001", food_name: "Hot tea (Garam Chai)", energy_kcal: "16", carb_g: "2.5", fibre_g: "0", protein_g: "0.4", fat_g: "0.5", sfa_mg: "321", servings_unit: "Tea Cup", unit_serving_energy_kcal: "34" });
    expect(r).toMatchObject({ source: "indb", name: "Hot tea", aliases: "Garam Chai", serving_label: "1 tea cup", serving_g: 212.5, per100: { calories: 16, sat_fat_g: 0.32 } });
  });
  it("reads an IFCT food: kJ to kcal, grams to mg, fibre inside carbs", () => {
    const r = parseIfct({ code: "A001", name: "Amaranth seed, black", lang: "H. Ramdana; Kan. Danthu beeja;", enerc: "1490", protcnt: "14.59", fatce: "5.74", choavldf: "59.98", fibtg: "7.02", ca: "0.181" });
    expect(r).toMatchObject({ aliases: "Ramdana, Danthu beeja", per100: { calories: 356.12, carbs_g: 67, calcium_mg: 181 } });
  });
  it("takes a packaged product only when its label has calories and a macro", () => {
    expect(parseOff({ code: "890", product_name: "Good Day", brands: "Britannia,Good Day", serving_quantity: "20", nutriments: { "energy-kcal_100g": 500, proteins_100g: 6, sodium_100g: 0.3 } })).toMatchObject({ brand: "Britannia", serving_g: 20, per100: { sodium_mg: 300 } });
    expect(parseOff({ code: "1", product_name: "Water", nutriments: {} })).toBeNull();
    expect(parseOff({ code: "2", product_name: "Odd", nutriments: { "energy-kcal_100g": 2400, fat_100g: 1 } })).toBeNull();
  });
  it("reads CSV and spreadsheet files", () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n')).toEqual([["a", "b"], ["x, y", 'say "hi"']]);
    const sheet = '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"/><c r="C2"><v>5</v></c></row>';
    expect(byHeader(parseSheet(sheet, "<si><t>name</t></si><si><t>Dal &amp; rice</t></si>"))[0].name).toBe("Dal & rice");
  });
  it("puts the closest name first", () => {
    const rows = [{ name: "Masala poha mix", brand: "MTR", source: "off" }, { name: "Poha", brand: null, source: "indb" }];
    expect(rankLibrary(rows, "poha")[0].name).toBe("Poha");
  });
});
