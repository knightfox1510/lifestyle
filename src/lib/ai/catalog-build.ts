import "server-only";

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { clampToSchema, toGeminiSchema } from "@/lib/ai/schemas";
import { MODELS, cleanGeminiKey } from "@/lib/ai/retry";
import { withThinkingFallback } from "@/lib/ai/gemini";
import { STAPLES } from "@/modules/nutrition/staples";
import { DISHES } from "@/modules/nutrition/dishes";
import { offConsensus, verifyEntry, type Macro, type OffProduct } from "@/modules/nutrition/catalog-verify";
import type { Nutrients } from "@/modules/nutrition/nutrients";
import { BRAND } from "@/lib/brand";
import { decryptSecret } from "@/lib/crypto";

/** The groups the list is built from: what Indians eat at home, out, on the go and from a packet. */
export const BUCKETS: { id: string; label: string; kind: string; count: number }[] = [
  { id: "maha_home", label: "Maharashtrian home food (bhaji, usal, amti, thalipeeth, pithla, varan bhaat, koshimbir…)", kind: "dish", count: 50 },
  { id: "maha_snacks", label: "Maharashtrian snacks and street food (misal, sabudana vada, kothimbir vadi, bhel, ragda pattice…)", kind: "fried_snack", count: 40 },
  { id: "gujarati", label: "Gujarati food and farsan (dhokla, khandvi, thepla, undhiyu, fafda, handvo…)", kind: "dish", count: 45 },
  { id: "punjabi", label: "Punjabi and North Indian home food (rajma, chole, kadhi, aloo gobi, sarson saag, parathas…)", kind: "dish", count: 55 },
  { id: "mughlai", label: "Restaurant North Indian and Mughlai (butter chicken, paneer tikka masala, biryanis, kebabs, naans…)", kind: "dish", count: 55 },
  { id: "south_tiffin", label: "South Indian tiffin (dosas, idlis, uttapam, vada, pongal, appam, puttu, pesarattu…)", kind: "dish", count: 45 },
  { id: "south_meals", label: "South Indian meals (sambar, rasam, poriyal, kootu, avial, curd rice, lemon rice, bisi bele bath, Chettinad, Kerala curries…)", kind: "dish", count: 55 },
  { id: "bengali", label: "Bengali, Odia and North-East food (machher jhol, shukto, luchi, aloo posto, momos, thukpa…)", kind: "dish", count: 45 },
  { id: "rajasthani", label: "Rajasthani and Madhya Pradesh food (dal baati churma, gatte, ker sangri, poha jalebi, bhutte ka kees…)", kind: "dish", count: 30 },
  { id: "goan_coastal", label: "Goan, Konkan, Malvani and coastal seafood (fish curry, sol kadhi, prawns, surmai fry, xacuti, vindaloo…)", kind: "dish", count: 40 },
  { id: "hyd_kashmir", label: "Hyderabadi, Kashmiri, Awadhi and Bihari food (haleem, rogan josh, litti chokha, galouti…)", kind: "dish", count: 35 },
  { id: "eggs_meat", label: "Everyday egg, chicken, mutton and fish dishes cooked at home in India (anda curry, chicken curry, keema, fish fry…)", kind: "dish", count: 45 },
  { id: "breads_rice", label: "Indian breads and rice dishes (rotis, bhakri, puri, kulcha, naan varieties, pulao, khichdi variations…)", kind: "bread", count: 45 },
  { id: "dals_sabzis", label: "Everyday dals and dry sabzis (moong, masoor, chana dal, bhindi, baingan bharta, methi, lauki, tinda, mixed veg…)", kind: "dish", count: 55 },
  { id: "breakfast", label: "Indian breakfasts (poha, upma, sheera, parathas, chilla, besan toast, sandwiches, cornflakes with milk…)", kind: "dish", count: 40 },
  { id: "street_chaat", label: "Chaat and street food across India (pani puri, sev puri, dahi puri, aloo tikki, kachori, samosa chaat, pav bhaji, frankie…)", kind: "fried_snack", count: 50 },
  { id: "indo_chinese", label: "Indo-Chinese (hakka noodles, fried rice, manchurian, chilli paneer, spring rolls, schezwan dishes…)", kind: "fast_food", count: 35 },
  { id: "chains_pizza_burger", label: "Fast-food chains in India with their exact item names (Domino's, Pizza Hut, McDonald's India, Burger King India, KFC India, Subway India, Taco Bell India…)", kind: "fast_food", count: 70 },
  { id: "cafes", label: "Café and coffee-chain items in India (Starbucks India, Café Coffee Day, Chaayos, Third Wave: drinks and food, by size)", kind: "fast_food", count: 45 },
  { id: "restaurant_continental", label: "Continental and café food as served in India (pasta, burgers, wraps, sandwiches, salads, momos, shawarma, rolls)", kind: "fast_food", count: 45 },
  { id: "chips", label: "Packaged chips and crisps sold in India, by brand and flavour (Lay's, Bingo, Pringles, Uncle Chipps, Too Yumm, Balaji, Haldiram's…)", kind: "chips", count: 50 },
  { id: "namkeen", label: "Packaged namkeen and mixtures (Haldiram's, Bikaji, Balaji: bhujia, aloo bhujia, moong dal, khatta meetha, chana jor…) and Kurkure flavours", kind: "chips", count: 50 },
  { id: "biscuits", label: "Biscuits and cookies sold in India (Parle-G, Marie, Good Day, Bourbon, Hide & Seek, Oreo, Dark Fantasy, digestive, Monaco, Krackjack…)", kind: "biscuit", count: 55 },
  { id: "chocolates", label: "Chocolates and candy sold in India (Dairy Milk variants, KitKat, 5 Star, Munch, Perk, Snickers, Kinder, Amul, Gems, Eclairs…)", kind: "chocolate", count: 50 },
  { id: "ice_cream", label: "Ice creams and frozen desserts sold in India (Amul, Kwality Wall's, Havmor, Baskin Robbins, Naturals, kulfi, cones, cups, sticks)", kind: "ice_cream", count: 45 },
  { id: "mithai", label: "Indian sweets / mithai (gulab jamun, rasgulla, jalebi, barfi, ladoo varieties, kaju katli, sandesh, halwa, modak, peda…)", kind: "sweet", count: 60 },
  { id: "bakery", label: "Indian bakery items (khari, toast rusk, puff pastries, nankhatai, cakes and pastries, buns, pav, bread varieties, muffins, brownies)", kind: "bakery", count: 45 },
  { id: "drinks_cold", label: "Cold drinks, juices and packaged drinks in India (Coca-Cola, Thums Up, Sprite, Maaza, Frooti, Real juices, Paper Boat, energy drinks, sodas) by can/bottle size", kind: "drink", count: 50 },
  { id: "drinks_hot_dairy", label: "Tea, coffee and dairy drinks in India (cutting chai, filter coffee, cold coffee, lassi, chaas, badam milk, milkshakes, Amul Kool, protein milk)", kind: "drink", count: 40 },
  { id: "dairy", label: "Dairy products sold in India (Amul and Mother Dairy milk types, paneer, cheese slices, butter, ghee, curd, Greek yogurt, flavoured yogurts, buttermilk)", kind: "dairy", count: 45 },
  { id: "instant", label: "Instant and ready foods sold in India (Maggi and other noodles, cup noodles, Yippee, ready-to-eat curries, MTR mixes, frozen parathas, frozen snacks)", kind: "packaged_meal", count: 50 },
  { id: "cereal_bars", label: "Breakfast cereals, muesli, oats products, granola and protein/energy bars sold in India (Kellogg's, Yoga Bar, RiteBite, Whole Truth, Saffola…)", kind: "cereal", count: 45 },
  { id: "spreads", label: "Spreads, sauces and condiments used in India (peanut butter, Nutella, jams, ketchup, mayonnaise, chutneys, pickles, honey brands)", kind: "condiment", count: 40 },
  { id: "dry_fruits", label: "Dry fruits, nuts, seeds and trail mixes as eaten in India (by piece or handful), roasted makhana and chana", kind: "fruit_veg", count: 35 },
  { id: "fasting", label: "Fasting (upvas / vrat) foods (sabudana, rajgira, singhara, sama rice, kuttu, vrat chips and namkeen)", kind: "dish", count: 30 },
  { id: "festival", label: "Festival and occasion foods (puran poli, modak, karanji, chakli, shankarpali, gujiya, thekua, pitha, payasam variants)", kind: "sweet", count: 40 },
  { id: "salads_healthy", label: "Healthy and diet foods common in Indian cities (sprouts salad, quinoa bowls, protein shakes, smoothie bowls, millet dishes, grilled chicken, egg-white omelette)", kind: "dish", count: 40 },
  { id: "alcohol", label: "Alcoholic drinks as served in India (beer bottle/can/pint, wine glass, whisky/rum/vodka pegs, common cocktails, breezers)", kind: "alcohol", count: 30 },
];

const listSchema = z.object({
  items: z.array(z.object({
    name: z.string().min(1).max(120),
    aliases: z.array(z.string().max(60)).max(10).describe("Other names: Hindi/Marathi/regional spellings, short forms"),
    brand: z.string().max(60).nullable(),
    veg: z.boolean().nullable(),
    serving_label: z.string().max(80).describe("A usual portion, e.g. '1 plate', '1 small pack (26 g)', '1 glass (250 ml)'"),
    serving_g: z.number().min(1).max(2000).describe("Grams (or ml for drinks) in that portion"),
  })).max(80),
});

const macroSchema = z.object({
  calories: z.number().min(0).max(950), protein_g: z.number().min(0).max(100), carbs_g: z.number().min(0).max(100), fat_g: z.number().min(0).max(100),
  fiber_g: z.number().min(0).max(60), sugar_g: z.number().min(0).max(100), sodium_mg: z.number().min(0).max(10000), sat_fat_g: z.number().min(0).max(100),
});
const detailSchema = z.object({
  items: z.array(z.object({
    key: z.string(),
    per100: macroSchema.describe("Per 100 g (or 100 ml) as eaten"),
    ingredients: z.array(z.object({ name: z.string().max(60), staple_key: z.string().max(40).nullable(), grams: z.number().min(0).max(2000) })).max(20).describe("Raw ingredients for ONE serving; empty for packaged/branded products"),
  })),
});
const secondSchema = z.object({ items: z.array(z.object({ key: z.string(), per100: macroSchema })) });

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const slug = (s: string) => norm(s).replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "").slice(0, 60) || `item_${Date.now()}`;

/**
 * Which Gemini key pays for the build, chosen on /admin/catalog:
 * - "free": GEMINI_BUILD_KEY, a free-tier key (only food names are sent, never anyone's data); slower, Google's daily limits.
 * - "app": GEMINI_API_KEY, the app's main key; fast, counted in AI use.
 * - "own": your household's own key from Settings → AI; fast, on your own Google bill, counted in AI use.
 */
export const BUILD_KEYS = ["free", "app", "own"] as const;
export type BuildKey = (typeof BUILD_KEYS)[number];
export const isBuildKey = (v: unknown): v is BuildKey => typeof v === "string" && (BUILD_KEYS as readonly string[]).includes(v);

async function householdKey(adminUserId: string): Promise<string> {
  const db = createAdminClient();
  const { data: p } = await db.from("profiles").select("active_household_id").eq("id", adminUserId).maybeSingle();
  if (!p?.active_household_id) return "";
  const { data } = await db.from("household_secrets").select("gemini_key_ciphertext").eq("household_id", p.active_household_id).maybeSingle();
  return data?.gemini_key_ciphertext ? cleanGeminiKey(decryptSecret(data.gemini_key_ciphertext)) : "";
}

/** Which keys are set up, so the page only offers those. */
export async function buildKeysAvailable(adminUserId: string): Promise<Record<BuildKey, boolean>> {
  return {
    free: Boolean(cleanGeminiKey(process.env.GEMINI_BUILD_KEY)),
    app: Boolean(cleanGeminiKey(process.env.GEMINI_API_KEY)),
    own: Boolean(await householdKey(adminUserId).catch(() => "")),
  };
}

/** The default when nothing was chosen: the free key if there is one (it costs nothing), else the app's. */
export const defaultBuildKey = (a: Record<BuildKey, boolean>): BuildKey => (a.free ? "free" : a.app ? "app" : "own");

async function ai(source: BuildKey, adminUserId: string) {
  const key = source === "free" ? cleanGeminiKey(process.env.GEMINI_BUILD_KEY) : source === "app" ? cleanGeminiKey(process.env.GEMINI_API_KEY) : await householdKey(adminUserId);
  if (!key) throw new Error(source === "free" ? "No free key: add GEMINI_BUILD_KEY in Vercel, or pick another key." : source === "app" ? "GEMINI_API_KEY isn't set." : "Your household has no own key: add one in Settings → AI, or pick another key.");
  return new GoogleGenAI({ apiKey: key });
}

/** Google's rate limits: "minute" (wait and carry on) or "day" (carry on tomorrow). */
export class QuotaError extends Error {
  constructor(public scope: "minute" | "day") { super(scope === "day" ? "Google's daily limit for this key is used up." : "Google's per-minute limit: waiting a minute."); }
}
export function quotaScope(e: unknown): "minute" | "day" | null {
  const s = `${(e as { status?: number })?.status ?? ""} ${String((e as Error)?.message ?? e)}`;
  if (!/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(s)) return null;
  return /per ?day|PerDay|daily/i.test(s) ? "day" : "minute";
}

/** One AI call. Lists and second estimates use Flash-Lite; ingredient breakdowns use Flash. Minimal thinking. */
async function ask<S extends z.ZodType>(schema: S, system: string, prompt: string, adminUserId: string, tier: "lite" | "flash" = "lite", source: BuildKey = "free"): Promise<z.infer<S>> {
  const model = tier === "lite" ? MODELS.lite : MODELS.standard;
  let r;
  const client = await ai(source, adminUserId);
  try {
    r = await withThinkingFallback(model, "minimal", (thinking) => client.models.generateContent({
      model, contents: prompt,
      config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: toGeminiSchema(schema), temperature: 0.2, ...thinking, abortSignal: AbortSignal.timeout(150_000) },
    }));
  } catch (e) {
    const q = quotaScope(e);
    if (q) throw new QuotaError(q);
    throw e;
  }
  // Count it in AI use (on the admin's household), so the build shows up in the costs. The free key isn't a bill.
  if (source === "free") return schema.parse(clampToSchema(JSON.parse(r.text ?? "{}"), schema));
  const u = r.usageMetadata ?? {};
  const db = createAdminClient();
  const { data: p } = await db.from("profiles").select("active_household_id").eq("id", adminUserId).maybeSingle();
  if (p?.active_household_id) await db.from("ai_usage").insert({ household_id: p.active_household_id, user_id: adminUserId, feature: "catalog_build", model, input_tokens: u.promptTokenCount ?? 0, output_tokens: u.candidatesTokenCount ?? 0, thinking_tokens: u.thoughtsTokenCount ?? 0 }).then(() => null, () => null);
  return schema.parse(clampToSchema(JSON.parse(r.text ?? "{}"), schema));
}

const BUILT_IN = new Set(DISHES.flatMap((d) => [norm(d.name.replace(/\(.*?\)/g, "")), ...d.name.split("/").map((x) => norm(x.replace(/\(.*?\)/g, "")))]));

/** Step 1 for one group: list foods (new names only) as pending entries. */
export async function listBucket(bucketId: string, adminUserId: string, source: BuildKey): Promise<{ added: number }> {
  const b = BUCKETS.find((x) => x.id === bucketId);
  if (!b) throw new Error("Unknown group.");
  const db = createAdminClient();
  const res = await ask(listSchema, "You build a food list for an Indian nutrition app. Be specific and realistic: use the names people actually type, include common Hindi/Marathi/regional spellings as aliases, give the usual portion in grams (ml for drinks). For packaged or chain items give the brand and the product as sold in India today. No duplicates, no vague entries ('snacks', 'curry').", `List about ${b.count} distinct items for: ${b.label}.`, adminUserId, "lite", source);
  const { data: existing } = await db.from("food_catalog").select("key, name");
  const have = new Set([...(existing ?? []).map((e: { name: string }) => norm(e.name)), ...BUILT_IN]);
  const keys = new Set((existing ?? []).map((e: { key: string }) => e.key));
  const rows = [];
  for (const it of res.items) {
    const full = it.brand && !norm(it.name).includes(norm(it.brand)) ? `${it.brand} ${it.name}` : it.name;
    if (have.has(norm(full)) || have.has(norm(it.name))) continue;
    let key = slug(full);
    while (keys.has(key)) key = `${key.slice(0, 55)}_${Math.floor(Math.random() * 1000)}`;
    keys.add(key);
    have.add(norm(full));
    rows.push({ key, name: full, aliases: [...new Set(it.aliases.map((a) => a.trim()).filter(Boolean))].slice(0, 20), category: b.kind, brand: it.brand, veg: it.veg, serving_label: it.serving_label, serving_g: it.serving_g, status: "pending", checks: { bucket: b.id } });
  }
  if (rows.length) {
    const { error } = await db.from("food_catalog").insert(rows);
    if (error) throw new Error(error.message);
  }
  return { added: rows.length };
}

const STAPLE_LIST = STAPLES.map((s) => `${s.key}=${s.name}`).join("; ");

/** Kinds of food sold in packets, with labels worth looking up. */
const PACKAGED = new Set(["chips", "biscuit", "chocolate", "ice_cream", "drink", "dairy", "packaged_meal", "cereal", "condiment"]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastOff = 0;

/**
 * Open Food Facts search (free, open product labels). Paced to their limit (about 10 searches a minute) and
 * forgiving: if it's busy or down, the item just goes the AI way.
 */
async function offSearch(name: string): Promise<OffProduct[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const wait = lastOff + 6500 - Date.now();
    if (wait > 0) await sleep(wait);
    lastOff = Date.now();
    try {
      const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(name)}&countries_tags_en=india&json=1&page_size=10&fields=product_name,brands,nutriments`;
      const res = await fetch(url, { headers: { "User-Agent": `Daybeat/1.0 (food list build; ${BRAND.site})` }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
      if (res.status === 503 || res.status === 429) continue;
      if (!res.ok) return [];
      return (((await res.json()) as { products?: OffProduct[] }).products ?? []);
    } catch {
      /* try once more */
    }
  }
  return [];
}

type Pending = { id: string; key: string; name: string; brand: string | null; category: string; serving_label: string | null; serving_g: number; aliases: string[]; checks: Record<string, unknown> | null };

/**
 * Step 2: nutrition for the next pending entries, cross-checked, then verified or flagged.
 *  - Packaged foods: real labels from Open Food Facts first. Two agreeing labels → verified, no AI at all;
 *    one label → it is the cross-check for a single AI estimate.
 *  - Dishes: one Flash call for an ingredient breakdown (checked against Daybeat's food data).
 *  - Anything still without a cross-check: one Flash-Lite call for a second, independent estimate.
 */
export async function detailNext(adminUserId: string, source: BuildKey): Promise<{ done: number; verified: number; flagged: number; left: number; labels: number }> {
  const db = createAdminClient();
  const { data } = await db.from("food_catalog").select("id, key, name, brand, category, serving_label, serving_g, aliases, checks").eq("status", "pending").order("created_at").limit(20);
  let rows = (data ?? []) as Pending[];
  if (!rows.length) return { done: 0, verified: 0, flagged: 0, left: 0, labels: 0 };
  // Label lookups are slow (paced): at most 8 packaged foods a step, so each step stays well under a minute or two.
  const packaged = rows.filter((r) => PACKAGED.has(r.category)).slice(0, 8);
  rows = [...packaged, ...rows.filter((r) => !PACKAGED.has(r.category))].slice(0, packaged.length ? 12 : 20);

  let verified = 0, flagged = 0, labels = 0;
  const save = async (r: Pending, v: { per100: Nutrients; status: "verified" | "flagged"; method: string; reasons: string[] }, extra: Record<string, unknown>, ingredients: unknown = null) => {
    await db.from("food_catalog").update({ per100: v.per100, ingredients, status: v.status, updated_at: new Date().toISOString(), checks: { ...(r.checks ?? {}), method: v.method, reasons: v.reasons, ...extra } }).eq("id", r.id);
    if (v.status === "verified") verified++; else flagged++;
  };

  // 1. Labels.
  const oneLabel = new Map<string, { per100: Nutrients; names: string[] }>();
  const left: Pending[] = [];
  for (const r of rows) {
    if (!PACKAGED.has(r.category)) { left.push(r); continue; }
    const c = offConsensus(await offSearch(r.name), { name: r.name, brand: r.brand, kind: r.category });
    if (c && c.count >= 2) {
      labels++;
      await save(r, { per100: c.per100, status: "verified", method: `labels (${c.count} Open Food Facts entries)`, reasons: [] }, { labels: c.names });
    } else {
      if (c) oneLabel.set(r.key, c);
      left.push(r);
    }
  }
  if (!left.length) {
    const { count } = await db.from("food_catalog").select("id", { count: "exact", head: true }).eq("status", "pending");
    return { done: rows.length, verified, flagged, left: count ?? 0, labels };
  }

  // 2. One AI call for the rest: per-100 g values, and ingredient breakdowns for dishes.
  const listText = left.map((r) => `- key ${r.key}: ${r.name}${r.brand ? ` (brand ${r.brand})` : ""}; serving ${r.serving_label ?? ""} = ${r.serving_g} g`).join("\n");
  const detail = await ask(detailSchema,
    `You give nutrition for foods as eaten in India. For each item give per 100 g (100 ml for drinks) values. For home-style and restaurant dishes also give the RAW ingredients for ONE serving, in grams, each mapped to one of these staple keys when it fits (else null): ${STAPLE_LIST}. For packaged or branded products give the typical label values and leave ingredients empty. Use realistic Indian recipes and portions; count the oil and ghee actually used.`,
    `Items:\n${listText}`, adminUserId, left.some((r) => !PACKAGED.has(r.category)) ? "flash" : "lite", source);

  // 3. A second, independent estimate only where there's no ingredient breakdown and no label.
  const needSecond = left.filter((r) => { const d = detail.items.find((x) => x.key === r.key); return (!d || d.ingredients.length < 2) && !oneLabel.has(r.key); });
  const second = needSecond.length
    ? await ask(secondSchema, "You are a nutrition database. Give typical values per 100 g (100 ml for drinks) for each product or dish as sold or served in India. Packaged products: the label values for the Indian version.", `Items:\n${needSecond.map((r) => `- key ${r.key}: ${r.name}${r.brand ? ` (brand ${r.brand})` : ""}`).join("\n")}`, adminUserId, "lite", source)
    : { items: [] };

  for (const r of left) {
    const d = detail.items.find((x) => x.key === r.key);
    if (!d) { await save(r, { per100: {}, status: "flagged", method: "none", reasons: ["no answer for this item"] }, {}); continue; }
    const label = oneLabel.get(r.key);
    const s = second.items.find((x) => x.key === r.key);
    const v = verifyEntry({ kind: r.category, servingG: Number(r.serving_g), direct: d.per100 as Macro, ingredients: d.ingredients.length >= 2 ? d.ingredients : null, second: (label?.per100 as Macro) ?? (s?.per100 as Macro) ?? null, alcohol: r.category === "alcohol" });
    // With a real label as the cross-check, keep the label's numbers.
    const result = label && v.method === "two estimates" && v.status === "verified" ? { ...v, per100: label.per100, method: "label (Open Food Facts) + estimate" } : v;
    await save(r, result, { direct: d.per100, second: label?.per100 ?? s?.per100 ?? null, ...(label ? { labels: label.names } : {}) }, d.ingredients.length ? d.ingredients : null);
  }
  const { count } = await db.from("food_catalog").select("id", { count: "exact", head: true }).eq("status", "pending");
  return { done: rows.length, verified, flagged, left: count ?? 0, labels };
}
