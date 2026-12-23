/**
 * Checks for an AI-built food list entry (pure; unit-tested). An entry goes live only if independent
 * estimates agree and the numbers make sense:
 *  1. Cross-check: the ingredient breakdown (computed from Daybeat's food data) or a second, separate AI
 *     estimate must agree with the direct estimate (calories within 20%, protein/carbs/fat close).
 *  2. Energy adds up: 4 × protein + 4 × carbs + 9 × fat ≈ calories.
 *  3. Plausible for its kind: chips aren't 150 kcal per 100 g, a soft drink isn't 300.
 */
import { STAPLE_BY_KEY } from "@/modules/nutrition/staples";
import type { Nutrients } from "@/modules/nutrition/nutrients";

export type Macro = { calories: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g?: number; sugar_g?: number; sodium_mg?: number; sat_fat_g?: number };

/** kcal per 100 g bounds by kind of food (wide on purpose: they catch mistakes, not variety). */
export const KCAL_BOUNDS: Record<string, [number, number]> = {
  drink: [0, 140], alcohol: [20, 350], sweet: [100, 620], chips: [380, 620], biscuit: [350, 560], chocolate: [350, 620],
  ice_cream: [80, 380], bakery: [200, 560], fried_snack: [180, 620], dish: [20, 450], bread: [150, 450], rice: [80, 350],
  fast_food: [100, 450], packaged_meal: [60, 520], cereal: [300, 480], condiment: [0, 900], fruit_veg: [10, 400], dairy: [30, 750], other: [0, 900],
};

/** Per 100 g of the dish from its ingredients (raw grams for one serving of `servingG` cooked). */
export function fromIngredients(ingredients: { staple_key: string | null; grams: number }[], servingG: number): { per100: Nutrients; coverage: number } {
  const total = ingredients.reduce((a, i) => a + Math.max(0, i.grams), 0);
  if (!total || !servingG) return { per100: {}, coverage: 0 };
  const sum: Record<string, number> = {};
  let matched = 0;
  for (const i of ingredients) {
    const water = !i.staple_key && /^water$/i.test(String((i as { name?: string }).name ?? ""));
    const s = i.staple_key ? STAPLE_BY_KEY[i.staple_key] : undefined;
    if (!s && !water) continue;
    matched += i.grams;
    if (!s) continue;
    for (const [k, v] of Object.entries(s.per100)) sum[k] = (sum[k] ?? 0) + ((v as number) * i.grams) / 100;
  }
  const per100 = Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, Math.round((v * 100 / servingG) * 10) / 10])) as Nutrients;
  return { per100, coverage: matched / total };
}

const close = (a: number, b: number, rel: number, abs: number) => Math.abs(a - b) <= Math.max(abs, rel * Math.max(a, b));

/** Do two per-100 g estimates agree? */
export function agree(a: Macro, b: Macro): string | null {
  if (!close(a.calories, b.calories, 0.2, 25)) return `calories disagree (${Math.round(a.calories)} vs ${Math.round(b.calories)})`;
  if (!close(a.protein_g, b.protein_g, 0.35, 3)) return `protein disagrees (${a.protein_g} vs ${b.protein_g} g)`;
  if (!close(a.fat_g, b.fat_g, 0.35, 3)) return `fat disagrees (${a.fat_g} vs ${b.fat_g} g)`;
  if (!close(a.carbs_g, b.carbs_g, 0.35, 5)) return `carbs disagree (${a.carbs_g} vs ${b.carbs_g} g)`;
  return null;
}

/** Calories match the macros (fibre counted at 2 kcal/g)? */
export function energyAddsUp(m: Macro): boolean {
  const fiber = m.fiber_g ?? 0;
  const est = 4 * m.protein_g + 4 * Math.max(0, m.carbs_g - fiber) + 2 * fiber + 9 * m.fat_g;
  return close(est, m.calories, 0.15, 20);
}

const asMacro = (n: Nutrients | Macro): Macro => ({ calories: n.calories ?? 0, protein_g: n.protein_g ?? 0, carbs_g: n.carbs_g ?? 0, fat_g: n.fat_g ?? 0, fiber_g: n.fiber_g ?? 0, sugar_g: (n as Nutrients).sugar_g, sodium_mg: (n as Nutrients).sodium_mg, sat_fat_g: (n as Nutrients).sat_fat_g });

/**
 * The verdict and the numbers to keep. The ingredient-based values win when they cover the dish (they
 * come from food data); otherwise the average of the two AI estimates.
 */
export function verifyEntry(e: { kind: string; servingG: number; direct: Macro; ingredients?: { staple_key: string | null; grams: number; name?: string }[] | null; second?: Macro | null; alcohol?: boolean }): { status: "verified" | "flagged"; per100: Nutrients; reasons: string[]; method: string } {
  const reasons: string[] = [];
  const direct = asMacro(e.direct);
  let chosen: Nutrients = { ...e.direct };
  let method = "single estimate";
  const ing = e.ingredients?.length ? fromIngredients(e.ingredients, e.servingG) : null;
  if (ing && ing.coverage >= 0.9 && ing.per100.calories !== undefined) {
    const d = agree(asMacro(ing.per100), direct);
    if (d) reasons.push(`ingredients vs estimate: ${d}`);
    // Food-data values, keeping the estimate's sugar/sodium where the ingredients don't say.
    chosen = { ...ing.per100, sugar_g: ing.per100.sugar_g ?? direct.sugar_g, sodium_mg: ing.per100.sodium_mg ?? direct.sodium_mg };
    method = "ingredients";
  } else if (e.second) {
    const d = agree(asMacro(e.second), direct);
    if (d) reasons.push(`two estimates: ${d}`);
    const avg = (k: keyof Macro) => { const a = direct[k], b = e.second![k]; return a === undefined || b === undefined ? (a ?? b) : Math.round(((a + b) / 2) * 10) / 10; };
    chosen = { calories: avg("calories"), protein_g: avg("protein_g"), carbs_g: avg("carbs_g"), fat_g: avg("fat_g"), fiber_g: avg("fiber_g"), sugar_g: avg("sugar_g"), sodium_mg: avg("sodium_mg"), sat_fat_g: avg("sat_fat_g") } as Nutrients;
    method = "two estimates";
  } else {
    reasons.push("no second check");
  }
  const m = asMacro(chosen);
  if (!e.alcohol && !energyAddsUp(m)) reasons.push(`calories don't match the macros (${Math.round(m.calories)} kcal vs ${Math.round(4 * m.protein_g + 4 * m.carbs_g + 9 * m.fat_g)} from P/C/F)`);
  const [lo, hi] = KCAL_BOUNDS[e.kind] ?? KCAL_BOUNDS.other;
  if (m.calories < lo || m.calories > hi) reasons.push(`${Math.round(m.calories)} kcal/100 g is unusual for ${e.kind.replace(/_/g, " ")} (${lo}–${hi})`);
  if (!(e.servingG > 0 && e.servingG <= 2000)) reasons.push("serving size missing or unrealistic");
  return { status: reasons.length ? "flagged" : "verified", per100: chosen, reasons, method };
}

/** A product from Open Food Facts (crowd-sourced labels). */
export type OffProduct = { product_name?: string; brands?: string; nutriments?: Record<string, number | string | undefined> };

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 1);
const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() && !isNaN(Number(v)) ? Number(v) : undefined);

/**
 * Real label values for a packaged product from Open Food Facts entries: only entries of the same brand whose
 * name shares most words with ours, with values that pass the energy and plausibility checks (crowd-sourced
 * data has slips, like per-serving numbers typed as per 100 g); then the ones that agree with the middle.
 * `count` ≥ 2 means two separate labels agree.
 */
export function offConsensus(products: OffProduct[], item: { name: string; brand: string | null; kind: string }): { per100: Nutrients; count: number; names: string[] } | null {
  const brandWords = words(item.brand ?? "");
  const nameWords = words(item.name).filter((w) => !brandWords.includes(w));
  const [lo, hi] = KCAL_BOUNDS[item.kind] ?? KCAL_BOUNDS.other;
  const ok = products.flatMap((p) => {
    const pw = new Set([...words(p.product_name ?? ""), ...words(p.brands ?? "")]);
    if (brandWords.length && !brandWords.every((w) => pw.has(w) || [...pw].some((x) => x.startsWith(w) || w.startsWith(x)))) return [];
    const shared = nameWords.filter((w) => pw.has(w) || pw.has(w.replace(/s$/, "")) || pw.has(`${w}s`)).length;
    if (nameWords.length && shared / nameWords.length < 0.6) return [];
    const n = p.nutriments ?? {};
    const kcal = num(n["energy-kcal_100g"]) ?? (num(n["energy_100g"]) !== undefined ? num(n["energy_100g"])! / 4.184 : undefined);
    const m = { calories: kcal ?? 0, protein_g: num(n["proteins_100g"]) ?? 0, carbs_g: num(n["carbohydrates_100g"]) ?? 0, fat_g: num(n["fat_100g"]) ?? 0, fiber_g: num(n["fiber_100g"]) ?? 0 };
    if (!kcal || kcal < lo || kcal > hi || !energyAddsUp(m)) return [];
    const sodium = num(n["sodium_100g"]);
    return [{ name: `${p.brands ?? ""} ${p.product_name ?? ""}`.trim(), per100: { ...m, sugar_g: num(n["sugars_100g"]), sat_fat_g: num(n["saturated-fat_100g"]), sodium_mg: sodium !== undefined ? Math.round(sodium * 1000) : undefined } as Nutrients }];
  });
  if (!ok.length) return null;
  const sorted = [...ok].sort((a, b) => a.per100.calories! - b.per100.calories!);
  const mid = sorted[Math.floor(sorted.length / 2)].per100.calories!;
  const near = ok.filter((x) => Math.abs(x.per100.calories! - mid) <= 0.12 * mid);
  const avg = (k: keyof Nutrients) => {
    const vs = near.map((x) => x.per100[k]).filter((v): v is number => typeof v === "number");
    return vs.length ? Math.round((vs.reduce((a, b) => a + b, 0) / vs.length) * 10) / 10 : undefined;
  };
  const per100 = Object.fromEntries((["calories", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "sat_fat_g", "sodium_mg"] as const).map((k) => [k, avg(k)]).filter(([, v]) => v !== undefined)) as Nutrients;
  return { per100, count: near.length, names: near.map((x) => x.name).slice(0, 3) };
}
