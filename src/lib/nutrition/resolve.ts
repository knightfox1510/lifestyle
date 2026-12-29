import "server-only";

import type { AppSession } from "@/lib/session";
import type { CustomFood, FoodRef, Recipe } from "@/lib/types";
import { STAPLE_BY_KEY, searchStaples } from "@/modules/nutrition/staples";
import { DISH_BY_KEY, dishNutrition, dishPer100, searchDishes, type Dish } from "@/modules/nutrition/dishes";
import { parseFdcFood, type FdcSearchFood } from "@/modules/nutrition/sources";
import { plausibleKcal, rankUsda } from "@/modules/nutrition/usda-rank";
import { dishKey } from "@/modules/food/plan";
import { NUTRIENT_KEYS, forGrams, type Nutrients } from "@/modules/nutrition/nutrients";
import { SOURCE_NAME, rankLibrary, type LibrarySource } from "@/modules/nutrition/library";
import { cleanIrritants, type Irritant } from "@/modules/nutrition/irritants";
import { catalogPerServing, loadCatalog, searchCatalog } from "@/lib/nutrition/catalog";
import type { CatalogEntry } from "@/modules/nutrition/local-meal";

/** A food with nutrition we can compute from. per100 is per 100 g; recipes may only know per serving. */
export type ResolvedFood = {
  ref: FoodRef;
  name: string;
  source: "Built-in" | "Your foods" | "USDA" | "Recipe" | "Indian dish" | "Daybeat foods" | "Your pick" | "Remembered" | "Indian Nutrient Databank" | "IFCT 2017" | "Open Food Facts";
  per100: Nutrients | null;
  perServing?: Nutrients | null;
  servingG?: number | null;
  servingLabel?: string | null;
  irritants: Irritant[];
};

const FDC = "https://api.nal.usda.gov/fdc/v1";
const usdaCache = new Map<string, ResolvedFood>();

function cleanNutrients(n: unknown): Nutrients {
  const out: Nutrients = {};
  if (!n || typeof n !== "object") return out;
  for (const k of NUTRIENT_KEYS) {
    const v = Number((n as Record<string, unknown>)[k]);
    if (Number.isFinite(v) && v >= 0) out[k] = v;
  }
  return out;
}

function fromCustom(f: CustomFood): ResolvedFood {
  return { ref: { kind: "custom", id: f.id }, name: f.brand && !f.name.includes(f.brand) ? `${f.name} (${f.brand})` : f.name, source: "Your foods", per100: cleanNutrients(f.nutrients), servingG: f.serving_g, irritants: cleanIrritants(f.irritants) };
}

function fromRecipe(r: Recipe): ResolvedFood | null {
  if (!r.nutrition) return null;
  const perServing = cleanNutrients(r.nutrition);
  const servingG = r.total_weight_g ? Number(r.total_weight_g) / r.servings : null;
  const per100 = servingG ? Object.fromEntries(Object.entries(perServing).map(([k, v]) => [k, (Number(v) * 100) / servingG])) : null;
  return { ref: { kind: "recipe", id: r.id }, name: r.title, source: "Recipe", per100: per100 as Nutrients | null, perServing, servingG, irritants: cleanIrritants(r.irritants) };
}

export function fromCatalog(e: CatalogEntry): ResolvedFood {
  return { ref: { kind: "catalog", key: e.key }, name: e.name, source: "Daybeat foods", per100: e.per100, perServing: catalogPerServing(e), servingG: e.servingG, servingLabel: e.servingLabel, irritants: [] };
}

type LibraryFood = { id: string; source: LibrarySource; name: string; brand: string | null; serving_label: string | null; serving_g: number | null; per100: Nutrients };
const LIBRARY_COLUMNS = "id, source, name, brand, serving_label, serving_g, per100";

export function fromLibrary(f: LibraryFood): ResolvedFood {
  const servingG = f.serving_g ? Number(f.serving_g) : null;
  const name = f.brand && !f.name.toLowerCase().includes(f.brand.toLowerCase()) ? `${f.brand} ${f.name}` : f.name;
  return { ref: { kind: "library", id: f.id }, name, source: SOURCE_NAME[f.source], per100: f.per100, perServing: servingG ? forGrams(f.per100, servingG) : null, servingG, servingLabel: f.serving_label, irritants: [] };
}

/** Foods imported from public databases (empty on a database that hasn't been updated yet). */
export async function searchLibrary(session: AppSession, query: string, limit = 8): Promise<ResolvedFood[]> {
  const words = query.toLowerCase().replace(/[%_\\,()]/g, " ").split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
  if (!words.length) return [];
  let q = session.supabase.from("food_library").select(LIBRARY_COLUMNS);
  for (const w of words) q = q.ilike("search", `%${w}%`);
  const { data } = await q.limit(80);
  return rankLibrary((data ?? []) as LibraryFood[], words.join(" "), limit).map(fromLibrary);
}

export function fromDish(d: Dish): ResolvedFood {
  return { ref: { kind: "dish", key: d.key }, name: d.name, source: "Indian dish", per100: dishPer100(d), perServing: dishNutrition(d), servingG: d.servingG, servingLabel: d.serving, irritants: d.irritants ?? [] };
}

async function fdcFetch(path: string, timeoutMs = 5000): Promise<unknown | null> {
  const key = process.env.FDC_API_KEY || "DEMO_KEY";
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${FDC}${path}${path.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(key)}`, { signal: ctrl.signal, next: { revalidate: 86400 } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export async function usdaSearch(query: string, limit = 6): Promise<ResolvedFood[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  // Ask for more than needed, then put the plain food ahead of products made from it.
  const body = (await fdcFetch(`/foods/search?query=${encodeURIComponent(q)}&pageSize=${Math.max(15, limit * 3)}&dataType=${encodeURIComponent("Foundation,SR Legacy")}`)) as { foods?: FdcSearchFood[] } | null;
  const all = (body?.foods ?? []).map((f) => {
    const p = parseFdcFood(f);
    const r: ResolvedFood = { ref: { kind: "usda", id: p.id }, name: p.name, source: "USDA", per100: p.per100, irritants: [] };
    usdaCache.set(p.id, r);
    return r;
  });
  return rankUsda(q, all).slice(0, limit);
}

async function usdaById(id: string): Promise<ResolvedFood | null> {
  if (!/^\d{1,10}$/.test(id)) return null;
  const hit = usdaCache.get(id);
  if (hit) return hit;
  const body = (await fdcFetch(`/food/${id}?format=abridged`)) as FdcSearchFood | null;
  if (!body?.fdcId) return null;
  const p = parseFdcFood(body);
  const r: ResolvedFood = { ref: { kind: "usda", id: p.id }, name: p.name, source: "USDA", per100: p.per100, irritants: [] };
  usdaCache.set(id, r);
  return r;
}

export type FoodAlias = { name_key: string; label: string; ref: FoodRef; per100: Nutrients; source: string | null; confirmed: boolean };

/** Loads the household's own foods and recipes once per request. */
export async function householdFoods(session: AppSession) {
  const [{ data: foods }, { data: recipes }, aliasRes] = await Promise.all([
    session.supabase.from("custom_foods").select("*").eq("household_id", session.household.id).order("name").limit(500),
    session.isModuleEnabled("recipes")
      ? session.supabase.from("recipes").select("id, title, servings, nutrition, total_weight_g, irritants").eq("household_id", session.household.id).not("nutrition", "is", null).limit(300)
      : Promise.resolve({ data: [] }),
    // Remembered matches (empty on a database that hasn't been updated yet).
    session.supabase.from("food_aliases").select("name_key, label, ref, per100, source, confirmed").eq("household_id", session.household.id).limit(2000),
  ]);
  const aliases = new Map(((aliasRes.data ?? []) as FoodAlias[]).map((a) => [a.name_key, a]));
  return { foods: (foods ?? []) as CustomFood[], recipes: (recipes ?? []) as Recipe[], aliases };
}

export async function resolveRef(session: AppSession, ref: FoodRef, cache?: Awaited<ReturnType<typeof householdFoods>>): Promise<ResolvedFood | null> {
  if (ref.kind === "staple") {
    const s = STAPLE_BY_KEY[ref.key];
    return s ? { ref, name: s.name, source: "Built-in", per100: s.per100, irritants: s.irritants } : null;
  }
  if (ref.kind === "dish") {
    const d = DISH_BY_KEY[ref.key];
    return d ? fromDish(d) : null;
  }
  if (ref.kind === "usda") return usdaById(ref.id);
  if (ref.kind === "catalog") {
    const e = (await loadCatalog()).find((x) => x.key === ref.key);
    return e ? fromCatalog(e) : null;
  }
  if (ref.kind === "library") {
    if (!/^[0-9a-f-]{36}$/.test(ref.id)) return null;
    const { data } = await session.supabase.from("food_library").select(LIBRARY_COLUMNS).eq("id", ref.id).maybeSingle();
    return data ? fromLibrary(data as LibraryFood) : null;
  }
  const hh = cache ?? (await householdFoods(session));
  if (ref.kind === "custom") {
    const f = hh.foods.find((x) => x.id === ref.id);
    return f ? fromCustom(f) : null;
  }
  const r = hh.recipes.find((x) => x.id === ref.id);
  return r ? fromRecipe(r) : null;
}

/** Search across your foods, recipes, Indian dishes, built-in staples and (optionally) USDA. */
export async function searchFoods(session: AppSession, query: string, opts: { usda?: boolean } = {}): Promise<ResolvedFood[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hh = await householdFoods(session);
  const mine = hh.foods.filter((f) => `${f.name} ${f.brand ?? ""}`.toLowerCase().includes(q)).slice(0, 6).map(fromCustom);
  const recipes = hh.recipes.filter((r) => r.title.toLowerCase().includes(q)).slice(0, 4).map(fromRecipe).filter(Boolean) as ResolvedFood[];
  const dishes = searchDishes(q, 5).map(fromDish);
  const catalog = searchCatalog(await loadCatalog(), q, 6).map(fromCatalog);
  const staples = searchStaples(q, 6).map((s) => ({ ref: { kind: "staple" as const, key: s.key }, name: s.name, source: "Built-in" as const, per100: s.per100, irritants: s.irritants }));
  const [library, usda] = await Promise.all([searchLibrary(session, query), opts.usda === false ? Promise.resolve([]) : usdaSearch(query, 6)]);
  return [...mine, ...recipes, ...dishes, ...catalog, ...staples, ...library, ...usda];
}

/**
 * Best match for an ingredient named by the AI: a staple key it chose, one of
 * the household's foods by name, otherwise the top USDA result.
 */
export async function matchIngredient(
  session: AppSession,
  hint: { staple_key?: string | null; custom_food?: string | null; search?: string | null; name: string; kcal_per_100g?: number | null },
  hh: Awaited<ReturnType<typeof householdFoods>>,
): Promise<ResolvedFood | null> {
  const expected = hint.kcal_per_100g ?? null;
  // 1. What you've logged (or fixed) before for this name: same food, same numbers every time.
  for (const key of [dishKey(hint.name), hint.search ? dishKey(hint.search) : ""].filter(Boolean)) {
    const a = hh.aliases?.get(key);
    if (a && a.per100?.calories !== undefined && (a.confirmed || plausibleKcal(a.per100.calories, expected, 2.5))) {
      return { ref: a.ref, name: a.label, source: a.confirmed ? "Your pick" : "Remembered", per100: a.per100, irritants: [] };
    }
  }
  // Every candidate must be believable next to the AI's own estimate, so a
  // wrong database hit (guava → guava pastry) can't slip through.
  const ok = (f: ResolvedFood | null, tolerance = 2) => Boolean(f && f.per100?.calories !== undefined && plausibleKcal(f.per100.calories, expected, tolerance));
  if (hint.custom_food) {
    const n = hint.custom_food.toLowerCase().trim();
    const f = hh.foods.find((x) => x.name.toLowerCase() === n) ?? hh.foods.find((x) => x.name.toLowerCase().includes(n));
    // Your own foods are trusted (they come from your labels).
    if (f) return fromCustom(f);
  }
  if (hint.staple_key && STAPLE_BY_KEY[hint.staple_key]) {
    const s = await resolveRef(session, { kind: "staple", key: hint.staple_key });
    if (ok(s, 3)) return s;
  }
  const stapleFor = (s: ReturnType<typeof searchStaples>[number] | undefined): ResolvedFood | null =>
    s ? { ref: { kind: "staple", key: s.key }, name: s.name, source: "Built-in", per100: s.per100, irritants: s.irritants } : null;
  // A built-in staple whose name covers every word of the ingredient beats a database guess.
  const strong = searchStaples(hint.name, 3).find((s) => hint.name.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !["pink", "fresh", "raw", "ripe"].includes(w)).every((w) => `${s.name} ${s.aliases}`.toLowerCase().includes(w)));
  if (strong && ok(stapleFor(strong))) return stapleFor(strong);
  const usda = await usdaSearch(hint.search || hint.name, 8);
  const best = usda.find((u) => ok(u));
  if (best) return best;
  const loose = stapleFor(searchStaples(hint.name, 1)[0]);
  if (ok(loose)) return loose;
  // Nothing believable: leave it unmatched so the AI's estimate is used and marked as such.
  return null;
}
