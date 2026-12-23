import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { Nutrients } from "@/modules/nutrition/nutrients";
import type { CatalogEntry } from "@/modules/nutrition/local-meal";

let cache: { at: number; rows: CatalogEntry[] } | null = null;

/** Daybeat's verified food list (verified or approved items), cached for ten minutes per server. */
export async function loadCatalog(): Promise<CatalogEntry[]> {
  if (cache && Date.now() - cache.at < 600_000) return cache.rows;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return [];
  const db = createAdminClient();
  const rows: CatalogEntry[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await db.from("food_catalog").select("key, name, aliases, category, brand, serving_label, serving_g, per100").in("status", ["verified", "approved"]).order("key").range(from, from + 999);
    if (error || !data?.length) break;
    for (const r of data as { key: string; name: string; aliases: string[] | null; category: string; brand: string | null; serving_label: string | null; serving_g: number | null; per100: Nutrients | null }[]) {
      if (!r.per100?.calories || !r.serving_g) continue;
      rows.push({ key: r.key, name: r.name, aliases: r.aliases ?? [], category: r.category, brand: r.brand, servingLabel: r.serving_label, servingG: Number(r.serving_g), per100: r.per100 });
    }
    if (data.length < 1000) break;
  }
  cache = { at: Date.now(), rows };
  return rows;
}

/** Forget the cache (after the admin approves or rebuilds items). */
export function resetCatalogCache() {
  cache = null;
}

/** Simple search over names, brands and aliases. */
export function searchCatalog(rows: CatalogEntry[], q: string, limit = 6): CatalogEntry[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored = rows
    .map((r) => {
      const hay = `${r.name} ${r.brand ?? ""} ${r.aliases.join(" ")}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return null;
      return { r, score: (r.name.toLowerCase().startsWith(q.toLowerCase()) ? 2 : 0) + (r.name.toLowerCase().includes(q.toLowerCase()) ? 1 : 0) - r.name.length / 200 };
    })
    .filter(Boolean) as { r: CatalogEntry; score: number }[];
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.r);
}

export const catalogPerServing = (e: CatalogEntry): Nutrients =>
  Object.fromEntries(Object.entries(e.per100).map(([k, v]) => [k, Math.round(((v as number) * e.servingG) / 100 * 10) / 10])) as Nutrients;
