/**
 * Public food databases, turned into one row shape (pure; unit-tested):
 *  - INDB, the Indian Nutrient Databank (recipes): https://www.anuvaad.org.in/indian-nutrient-databank/
 *  - IFCT 2017, Indian Food Composition Tables, ICMR-NIN (raw foods)
 *  - Open Food Facts (packaged foods, ODbL): https://world.openfoodfacts.org
 */
import type { Nutrients, NutrientKey } from "./nutrients";

export const LIBRARY_SOURCES = ["indb", "ifct", "off"] as const;
export type LibrarySource = (typeof LIBRARY_SOURCES)[number];
export const SOURCE_NAME = { indb: "Indian Nutrient Databank", ifct: "IFCT 2017", off: "Open Food Facts" } as const satisfies Record<LibrarySource, string>;

export type LibraryRow = {
  source: LibrarySource;
  source_id: string;
  name: string;
  brand: string | null;
  aliases: string;
  serving_label: string | null;
  serving_g: number | null;
  per100: Nutrients;
};

const num = (v: unknown): number | undefined => {
  if (v === "" || v === null || v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** Rounded values, keeping only what's known. Null when there are no calories or they're impossible. */
function per100(values: [NutrientKey, number | undefined][]): Nutrients | null {
  const out = Object.fromEntries(values.filter(([, v]) => v !== undefined).map(([k, v]) => [k, Math.round(v! * 100) / 100])) as Nutrients;
  if (out.calories === undefined || out.calories > 950) return null;
  for (const k of ["protein_g", "carbs_g", "fat_g", "fiber_g"] as const) if ((out[k] ?? 0) > 100) return null;
  return out;
}

const servingOk = (g: number | undefined) => (g && g >= 1 && g <= 5000 ? Math.round(g * 10) / 10 : null);
const sum = (a?: number, b?: number) => (a === undefined ? undefined : a + (b ?? 0));

/** "Hot tea (Garam Chai)" → name "Hot tea", also found as "Garam Chai". */
export function splitName(name: string): { name: string; aliases: string } {
  const also = [...name.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].trim()).filter(Boolean);
  const main = name.replace(/\s*\([^)]*\)/g, "").trim();
  return { name: (main || name).slice(0, 160), aliases: also.join(", ").slice(0, 500) };
}

/** One INDB row by column name. Its carbs leave out fibre; ours include it. */
export function parseIndb(row: Record<string, string>): LibraryRow | null {
  const values = per100([
    ["calories", num(row.energy_kcal)], ["protein_g", num(row.protein_g)], ["carbs_g", sum(num(row.carb_g), num(row.fibre_g))], ["fat_g", num(row.fat_g)], ["fiber_g", num(row.fibre_g)],
    ["sugar_g", num(row.freesugar_g)], ["sat_fat_g", num(row.sfa_mg) === undefined ? undefined : num(row.sfa_mg)! / 1000], ["sodium_mg", num(row.sodium_mg)], ["potassium_mg", num(row.potassium_mg)],
    ["calcium_mg", num(row.calcium_mg)], ["iron_mg", num(row.iron_mg)], ["magnesium_mg", num(row.magnesium_mg)], ["zinc_mg", num(row.zinc_mg)], ["vit_a_mcg", num(row.vita_ug)],
    ["vit_c_mg", num(row.vitc_mg)], ["folate_mcg", num(row.folate_ug)],
  ]);
  const id = row.food_code?.trim();
  if (!values || !id || !row.food_name?.trim()) return null;
  // The serving's weight isn't given: work it out from its calories.
  const perServing = num(row.unit_serving_energy_kcal);
  const grams = perServing && values.calories ? servingOk((perServing / values.calories) * 100) : null;
  const unit = row.servings_unit?.trim().toLowerCase();
  return { source: "indb", source_id: id, ...splitName(row.food_name.trim()), brand: null, serving_label: grams && unit ? `1 ${unit}`.slice(0, 60) : null, serving_g: grams, per100: values };
}

/** One IFCT row by short column name. Energy is in kJ; minerals and vitamins are in grams. */
export function parseIfct(row: Record<string, string>): LibraryRow | null {
  const to = (v: unknown, x: number) => (num(v) === undefined ? undefined : num(v)! * x);
  const values = per100([
    ["calories", to(row.enerc, 1 / 4.184)], ["protein_g", num(row.protcnt)], ["carbs_g", sum(num(row.choavldf), num(row.fibtg))], ["fat_g", num(row.fatce)], ["fiber_g", num(row.fibtg)],
    ["sugar_g", num(row.fsugar)], ["sat_fat_g", num(row.fasat)], ["sodium_mg", to(row.na, 1000)], ["potassium_mg", to(row.k, 1000)], ["calcium_mg", to(row.ca, 1000)],
    ["iron_mg", to(row.fe, 1000)], ["magnesium_mg", to(row.mg, 1000)], ["zinc_mg", to(row.zn, 1000)], ["vit_c_mg", to(row.vitc, 1000)], ["folate_mcg", to(row.folsum, 1e6)],
  ]);
  const id = row.code?.trim();
  if (!values || !id || !row.name?.trim()) return null;
  // Local names come as "H. Ramdana; Kan. Danthu beeja;": drop the language tags.
  const local = (row.lang ?? "").split(";").map((x) => x.replace(/^\s*[A-Z][a-z]{0,3}\.\s*/, "").trim()).filter(Boolean);
  const { name, aliases } = splitName(row.name.trim());
  return { source: "ifct", source_id: id, name, brand: null, aliases: [aliases, ...new Set(local)].filter(Boolean).join(", ").slice(0, 500), serving_label: null, serving_g: null, per100: values };
}

export type OffItem = { code?: string; product_name?: string; brands?: string | string[]; serving_size?: string; serving_quantity?: number | string; nutriments?: Record<string, unknown> };

/** One Open Food Facts product with calories on its label. */
export function parseOff(p: OffItem): LibraryRow | null {
  const n = p.nutriments ?? {};
  const at = (k: string, x = 1) => (num(n[`${k}_100g`]) === undefined ? undefined : num(n[`${k}_100g`])! * x);
  const values = per100([
    ["calories", at("energy-kcal")], ["protein_g", at("proteins")], ["carbs_g", at("carbohydrates")], ["fat_g", at("fat")], ["fiber_g", at("fiber")],
    ["sugar_g", at("sugars")], ["sat_fat_g", at("saturated-fat")], ["sodium_mg", at("sodium", 1000)],
  ]);
  const name = p.product_name?.trim();
  const code = p.code?.trim();
  // A label with calories but no macros at all is usually half filled in.
  if (!values || !name || name.length < 2 || !code || (values.protein_g === undefined && values.carbs_g === undefined && values.fat_g === undefined)) return null;
  const brand = (Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(",")[0])?.trim().slice(0, 80) || null;
  const grams = servingOk(num(p.serving_quantity));
  return { source: "off", source_id: code.slice(0, 64), name: name.slice(0, 160), brand, aliases: "", serving_label: grams ? "1 serving" : null, serving_g: grams, per100: values };
}

/** A small CSV reader for the IFCT file: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
const colIndex = (ref: string) => [...ref.replace(/\d+$/, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Rows of a spreadsheet's first sheet, from its sheet and shared-strings XML. */
export function parseSheet(sheetXml: string, stringsXml: string): string[][] {
  const texts = (s: string) => unxml([...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));
  const shared = [...stringsXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  return [...sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
    const out: string[] = [];
    for (const m of r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /r="([A-Z]+\d+)"/.exec(m[1])?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(m[2] ?? "")?.[1];
      const value = /t="s"/.test(m[1]) ? (shared[Number(v)] ?? "") : /t="inlineStr"/.test(m[1]) ? texts(m[2] ?? "") : unxml(v ?? "");
      out[ref ? colIndex(ref) : out.length] = value;
    }
    return out;
  });
}

/** Rows as objects keyed by the header row. */
export const byHeader = (rows: string[][], key: (h: string) => string = (h) => h.trim()) => {
  const [head, ...rest] = rows;
  // A sheet row can skip cells, leaving holes.
  const names = Array.from(head ?? [], (h) => key(h ?? ""));
  return rest.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] ?? ""])));
};

/** Which library foods to show first for a search: your words at the start, shorter names, Indian sources. */
export function rankLibrary<T extends { name: string; brand: string | null; source: string }>(rows: T[], q: string, limit = 8): T[] {
  const s = q.toLowerCase().trim();
  const bias: Record<string, number> = { indb: 0.6, ifct: 0.4, off: 0 };
  const score = (r: T) => {
    const name = r.name.toLowerCase();
    return (name === s ? 4 : 0) + (name.startsWith(s) ? 2 : 0) + (name.includes(s) ? 1 : 0) + ((r.brand ?? "").toLowerCase().startsWith(s.split(" ")[0]) ? 1 : 0) + (bias[r.source] ?? 0) - name.length / 200;
  };
  return [...rows].sort((a, b) => score(b) - score(a)).slice(0, limit);
}
