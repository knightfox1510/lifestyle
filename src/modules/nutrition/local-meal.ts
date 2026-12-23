/**
 * Typed meals worked out without AI (pure; unit-tested). When every part of "2 rotis and a katori of
 * toor dal" is exactly one built-in dish or food with a clear amount, the numbers come straight from
 * Daybeat's own food data: free, instant and as accurate as the AI path (which uses the same data).
 * Anything unclear (an unknown food, two possible matches, an amount we can't turn into grams) returns
 * null, and the meal goes to the AI as before.
 */
import { DISHES, dishNutrition, type Dish } from "@/modules/nutrition/dishes";
import { STAPLES, type Staple } from "@/modules/nutrition/staples";
import { VOLUME_ML, measureMeta, unitsFor } from "@/modules/nutrition/measures";
import { mealParts } from "@/modules/food/known";

export type LocalItem = {
  description: string;
  quantity: string | null;
  dish_key: string | null;
  /** An item from the verified food list (servings in dish_servings). */
  catalog_key?: string | null;
  dish_servings: number | null;
  components: { name: string; grams: number; staple_key: string }[];
  estimate: { calories: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number };
};

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}½¼¾/.\s]/gu, " ").replace(/\s+/g, " ").trim();

const NUM_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5, "½": 0.5, "¼": 0.25, "¾": 0.75, dozen: 12 };
// Units → our unit key. "bowl" counts as a katori (the usual Indian serving bowl).
const UNIT_WORDS: Record<string, string> = {
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g", ml: "ml",
  katori: "katori", katoris: "katori", vati: "katori", bowl: "bowl", bowls: "bowl",
  cup: "cup", cups: "cup", glass: "glass", glasses: "glass",
  tbsp: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp", tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp",
  plate: "serving", plates: "serving", serving: "serving", servings: "serving", portion: "serving",
  piece: "piece", pieces: "piece", pc: "piece", pcs: "piece", nos: "piece", slice: "piece", slices: "piece",
  packet: "serving", packets: "serving", pack: "serving", packs: "serving", bottle: "serving", bottles: "serving", can: "serving", cans: "serving", scoop: "serving", scoops: "serving",
};
// Words that don't change what the food is.
const FILLER = new Set(["of", "boiled", "fresh", "ripe", "medium", "homemade", "home", "made", "hot", "warm", "cold", "some", "plain"]);

/** An item from Daybeat's verified food list (loaded by the server). */
export type CatalogEntry = { key: string; name: string; aliases: string[]; category: string; brand: string | null; servingLabel: string | null; servingG: number; per100: import("@/modules/nutrition/nutrients").Nutrients };

type Target = { kind: "dish"; dish: Dish } | { kind: "staple"; staple: Staple } | { kind: "catalog"; item: CatalogEntry };
type IndexEntry = { target: Target; names: string[]; aliasWords: string[] };

/** Names a food is known by: its name split on "/" without brackets, and its alias text. */
const variants = (name: string) => name.split("/").map((p) => norm(p.replace(/\(.*?\)/g, ""))).filter(Boolean);
const INDEX: IndexEntry[] = [
  ...DISHES.map((d) => ({ target: { kind: "dish" as const, dish: d }, names: variants(d.name), aliasWords: norm(d.aliases).split(" ") })),
  ...STAPLES.map((s) => ({ target: { kind: "staple" as const, staple: s }, names: variants(s.name.split(",")[0]).concat(variants(s.name)), aliasWords: norm(s.aliases).split(" ") })),
];

const containsRun = (words: string[], run: string[]) => {
  for (let i = 0; i + run.length <= words.length; i++) if (run.every((w, j) => words[i + j] === w)) return true;
  return false;
};

// Catalog items match only by their name or a whole alias (they have many look-alikes: "Lay's Classic" vs "Lay's Magic Masala").
const catalogIndex = new WeakMap<CatalogEntry[], IndexEntry[]>();
const indexFor = (catalog: CatalogEntry[]) => {
  let idx = catalogIndex.get(catalog);
  if (!idx) {
    idx = catalog.map((c) => ({ target: { kind: "catalog" as const, item: c }, names: [norm(c.name), ...c.aliases.map(norm)].filter(Boolean), aliasWords: [] }));
    catalogIndex.set(catalog, idx);
  }
  return idx;
};

/** The one food this name means, or null if none or more than one fit equally well. */
export function matchFood(name: string, catalog: CatalogEntry[] = []): Target | null {
  const tries = [name, name.replace(/es$/, ""), name.replace(/s$/, "")].filter((x, i, a) => x && a.indexOf(x) === i);
  const all = catalog.length ? [...INDEX, ...indexFor(catalog)] : INDEX;
  // Best: the food's own name (any spelling). Then: its alias text. Ties at the best level mean we can't be sure.
  const levels = [(e: IndexEntry, q: string) => e.names.includes(q), (e: IndexEntry, q: string) => containsRun(e.aliasWords, q.split(" "))];
  for (const level of levels) {
    for (const q of tries) {
      const hits = all.filter((e) => level(e, q));
      if (hits.length === 1) return hits[0].target;
      if (hits.length > 1) {
        // A dish and the raw food it's named after (e.g. "samosa"): the dish is what people eat. The built-in
        // dishes are hand-checked, so they win a tie with the food list.
        const dishes = hits.filter((h) => h.target.kind === "dish");
        if (dishes.length === 1) return dishes[0].target;
        const listed = hits.filter((h) => h.target.kind === "catalog");
        return !dishes.length && listed.length === 1 && hits.length === 1 ? listed[0].target : null;
      }
    }
  }
  return null;
}

const parseAmount = (tok: string): number | null => {
  if (tok in NUM_WORDS) return NUM_WORDS[tok];
  const frac = tok.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  return /^\d+(\.\d+)?$/.test(tok) ? Number(tok) : null;
};

/** "2 rotis", "a katori of toor dal", "200g curd", "1.5 cups rice" → amount, unit and food. */
export function parsePart(part: string): { amount: number; unit: string | null; name: string; quantityText: string | null } | null {
  let words = norm(part).replace(/(\d)(g|gm|gms|ml)\b/g, "$1 $2").split(" ");
  let amount = 1;
  let explicit = false;
  const a = parseAmount(words[0] ?? "");
  if (a !== null) { amount = a; explicit = true; words = words.slice(1); }
  // "1 and a half" / "1.5": handled above; "half a katori" → 0.5 then "a".
  if (explicit && (words[0] === "a" || words[0] === "an")) words = words.slice(1);
  let unit: string | null = null;
  if (words[0] && UNIT_WORDS[words[0]]) { unit = UNIT_WORDS[words[0]]; words = words.slice(1); }
  words = words.filter((w) => !FILLER.has(w));
  if (!words.length || amount <= 0 || amount > (unit === "g" || unit === "ml" ? 3000 : 50)) return null;
  const quantityText = explicit || unit ? `${amount}${unit ? ` ${unit}` : ""}` : null;
  return { amount, unit, name: words.join(" "), quantityText };
}

const round = (n: number) => Math.round(n * 10) / 10;

/** The whole meal locally, or null if any part needs the AI. */
export function localMeal(text: string, catalog: CatalogEntry[] = []): LocalItem[] | null {
  if (!text.trim() || text.length > 200 || /\b(no|without|less|extra|half of|leftover|homemade|restaurant|hotel|big|large|small|huge)\b/i.test(text)) return null;
  const parts = mealParts(text);
  if (!parts.length || parts.length > 6) return null;
  const items: LocalItem[] = [];
  for (const p of parts) {
    const parsed = parsePart(p);
    if (!parsed) return null;
    // In a meal of several things, each needs its own amount ("with sambar" could be a spoon or a bowl).
    if (parts.length > 1 && !parsed.quantityText) return null;
    const food = matchFood(parsed.name, catalog);
    if (!food) return null;
    if (food.kind === "catalog") {
      const c = food.item;
      let servings: number;
      if (!parsed.unit || parsed.unit === "serving" || parsed.unit === "piece" || parsed.unit === "bowl") servings = parsed.amount;
      else if (parsed.unit === "g" || parsed.unit === "ml") servings = parsed.amount / c.servingG;
      else servings = (parsed.amount * VOLUME_ML[parsed.unit as keyof typeof VOLUME_ML]) / c.servingG;
      if (!(servings > 0) || servings > 20) return null;
      items.push({ description: c.name, quantity: parsed.quantityText ?? c.servingLabel, dish_key: null, catalog_key: c.key, dish_servings: round(servings), components: [], estimate: est(c.per100, (servings * c.servingG) / 100) });
      continue;
    }
    if (food.kind === "dish") {
      const d = food.dish;
      let servings: number;
      if (!parsed.unit || parsed.unit === "serving" || parsed.unit === "piece" || parsed.unit === "bowl") servings = parsed.amount;
      else if (parsed.unit === "g" || parsed.unit === "ml") servings = parsed.amount / d.servingG;
      else servings = (parsed.amount * VOLUME_ML[parsed.unit as keyof typeof VOLUME_ML]) / d.servingG;
      if (!(servings > 0) || servings > 20) return null;
      const n = dishNutrition(d);
      items.push({ description: d.name, quantity: parsed.quantityText ?? d.serving, dish_key: d.key, dish_servings: round(servings), components: [], estimate: est(n, servings) });
    } else {
      const s = food.staple;
      const unitKey = parsed.unit === "bowl" ? "cup" : parsed.unit ?? (measureMeta(s.key).piece ? "piece" : null);
      const unit = unitKey ? unitsFor({ stapleKey: s.key }).find((u) => u.key === unitKey) : null;
      if (!unit) return null;
      const grams = round(parsed.amount * unit.grams);
      if (!(grams > 0) || grams > 3000) return null;
      items.push({ description: s.name.split(" (")[0], quantity: parsed.quantityText, dish_key: null, dish_servings: null, components: [{ name: s.name, grams, staple_key: s.key }], estimate: est(s.per100, grams / 100) });
    }
  }
  return items;
}

function est(n: { calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number; fiber_g?: number }, factor: number) {
  const r = (v: number | undefined) => Math.round((v ?? 0) * factor * 10) / 10;
  return { calories: r(n.calories), protein_g: r(n.protein_g), carbs_g: r(n.carbs_g), fat_g: r(n.fat_g), fiber_g: r(n.fiber_g) };
}

/**
 * The food-list entry an AI-named item refers to ("Lay's Classic Salted chips" → Lay's Classic Salted), or
 * null. An entry matches when its whole name or one of its aliases appears in the description; the longest
 * such match must be the only one of its length (so "Lay's chips" can't pick a flavour at random).
 */
export function catalogMatch(description: string, catalog: CatalogEntry[]): CatalogEntry | null {
  const words = norm(description).split(" ").filter((w) => !FILLER.has(w));
  if (!words.length || !catalog.length) return null;
  const singular = words.map((w) => w.replace(/s$/, ""));
  let best: { e: CatalogEntry; len: number }[] = [];
  for (const e of catalog) {
    let len = 0;
    for (const n of [e.name, ...e.aliases]) {
      const run = norm(n).split(" ").filter(Boolean);
      // A one-word name must be distinctive (not "tea", "chips"): at least 5 letters.
      if (!run.length || (run.length === 1 && run[0].length < 5)) continue;
      const runS = run.map((w) => w.replace(/s$/, ""));
      if (containsRun(words, run) || containsRun(singular, runS)) len = Math.max(len, run.length);
    }
    if (!len) continue;
    if (!best.length || len > best[0].len) best = [{ e, len }];
    else if (len === best[0].len) best.push({ e, len });
  }
  return best.length === 1 ? best[0].e : null;
}

/**
 * Servings of a food-list entry for an AI-described item: from the grams it estimated, else from its calorie
 * estimate. Null when the AI's estimate and the entry are too far apart to be the same thing.
 */
export function catalogServings(e: CatalogEntry, ai: { grams: number | null; calories: number | null }): number | null {
  const perServingKcal = ((e.per100.calories ?? 0) * e.servingG) / 100;
  let servings = ai.grams && ai.grams > 0 ? ai.grams / e.servingG : ai.calories && perServingKcal ? ai.calories / perServingKcal : 1;
  servings = Math.round(servings * 4) / 4 || 0.25;
  if (servings < 0.1 || servings > 20) return null;
  // Same food? The AI's own calories should be within 2.5× of the list's for that amount.
  if (ai.calories && perServingKcal) {
    const listed = perServingKcal * servings;
    if (ai.calories > listed * 2.5 || ai.calories < listed / 2.5) return null;
  }
  return servings;
}
