import "server-only";

import { unzipSync, strFromU8 } from "fflate";
import { createAdminClient } from "@/lib/supabase/admin";
import { BRAND } from "@/lib/brand";
import { byHeader, parseCsv, parseIfct, parseIndb, parseOff, parseSheet, type LibraryRow, type OffItem } from "@/modules/nutrition/library";

const INDB_URL = "https://www.anuvaad.org.in/wp-content/uploads/2020/07/Anuvaad_INDB_2024.11.xlsx";
// The tables as published in this package, at a fixed version.
const IFCT_URL = "https://cdn.jsdelivr.net/npm/@ifct2017/compositions@2.0.9/index.csv";
const OFF_PAGE = 100;

const get = async (url: string) => {
  const res = await fetch(url, { headers: { "User-Agent": `Daybeat/1.0 (food list import; ${BRAND.site})` }, cache: "no-store", signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(res.status === 429 || res.status === 503 ? "busy" : `The download failed (${res.status}).`);
  return res;
};

async function save(rows: LibraryRow[]) {
  const db = createAdminClient();
  const unique = [...new Map(rows.map((r) => [`${r.source}:${r.source_id}`, r])).values()];
  for (let i = 0; i < unique.length; i += 500) {
    const { error } = await db.from("food_library").upsert(unique.slice(i, i + 500).map((r) => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: "source,source_id" });
    if (error) throw new Error(error.message);
  }
  return unique.length;
}

export async function importIndb(): Promise<number> {
  const files = unzipSync(new Uint8Array(await (await get(INDB_URL)).arrayBuffer()));
  const rows = parseSheet(strFromU8(files["xl/worksheets/sheet1.xml"]), strFromU8(files["xl/sharedStrings.xml"]));
  return save(byHeader(rows).map(parseIndb).filter((r) => r !== null));
}

export async function importIfct(): Promise<number> {
  // Headers read "Energy; enerc": the short name after the semicolon.
  const rows = byHeader(parseCsv(await (await get(IFCT_URL)).text()), (h) => h.split(";").pop()!.trim());
  return save(rows.map(parseIfct).filter((r) => r !== null));
}

/** One page of the products sold in India, most scanned first. `busy` means try the same page again shortly. */
export async function importOffPage(page: number): Promise<{ saved: number; pages: number; busy?: boolean }> {
  const url = `https://world.openfoodfacts.org/api/v2/search?countries_tags_en=india&sort_by=unique_scans_n&page_size=${OFF_PAGE}&page=${page}&fields=code,product_name,brands,serving_size,serving_quantity,nutriments`;
  let body: { count?: number; products?: OffItem[] };
  try {
    body = await (await get(url)).json();
  } catch {
    return { saved: 0, pages: 0, busy: true };
  }
  const saved = await save((body.products ?? []).map(parseOff).filter((r) => r !== null));
  return { saved, pages: body.products?.length ? Math.ceil((body.count ?? 0) / OFF_PAGE) : page };
}
