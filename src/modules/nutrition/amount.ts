/** An amount of a food: which measure, how many, and what can be picked instead. Pure. */
import type { Unit } from "./measures";

/** Kept on a diary entry, so it can be changed later in the same measures. */
export type Measure = { unit: string; amount: number; units: { key: string; label: string; grams: number }[] };

const GRAM_LIKE = new Set(["g", "ml", "whole_g"]);
export const isGramLike = (key: string) => GRAM_LIKE.has(key);
export const stepFor = (key: string) => (GRAM_LIKE.has(key) ? 10 : 0.5);

const round = (n: number, p = 100) => Math.round(n * p) / p;

/** The same amount of food in another measure: grams to the gram, counts to the nearest quarter. */
export function convert(grams: number, unit: { key: string; grams: number }): number {
  const raw = grams / unit.grams;
  return GRAM_LIKE.has(unit.key) ? Math.round(raw) : Math.max(0.25, Math.round(raw * 4) / 4);
}

export const toMeasure = (units: Unit[], unit: string, amount: number): Measure => ({ unit, amount, units: units.slice(0, 8).map((u) => ({ key: u.key, label: u.label.slice(0, 40), grams: round(u.grams) })) });

const FRACTION: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };
/** 1.5 → "1½". */
export function amountText(n: number): string {
  const whole = Math.floor(n);
  const f = FRACTION[String(round(n - whole))];
  return f ? `${whole || ""}${f}` : String(round(n));
}

/** "2 katori", "150 g", "1½ bhakri". */
export function quantityText(amount: number, unit: { key: string; label: string }): string {
  if (unit.key === "g") return `${round(amount)} g`;
  if (unit.key === "ml") return `${round(amount)} ml`;
  if (unit.key === "whole_g") return `${round(amount)} g whole`;
  const word = unit.label.replace(/\s*\(.*\)$/, "");
  return `${amountText(amount)} ${word === "serving" && amount !== 1 ? "servings" : word}`.slice(0, 60);
}

/** A shared portion of a measured amount. */
export const scaleMeasure = (m: unknown, factor: number): Measure | null => {
  const x = m as Measure | null | undefined;
  return x?.units?.length ? { ...x, amount: round(x.amount * factor) } : null;
};

/** Probably a slip: 350 tikkas, or 3 kg of anything. */
export const oddAmount = (amount: number, unit: { key: string; grams: number }) => amount * unit.grams > 2000 || (!GRAM_LIKE.has(unit.key) && amount > 20);

/** Your own bowl: katori measures follow its size (a standard one is 150 ml). */
export const withKatori = <U extends { key: string; grams: number }>(units: U[], ml: number): U[] => (ml === 150 ? units : units.map((u) => (u.key === "katori" ? { ...u, grams: round((u.grams * ml) / 150) } : u)));

const NUMBER: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, half: 0.5, one: 1, two: 2, three: 3 };

/** "0.5 guava", "2 rotis", "1½ katori" → how many of what. */
export function parseQuantity(q: string | null | undefined): { n: number; word: string } | null {
  const m = (q ?? "").split(",")[0].trim().match(/^(\d+(?:\.\d+)?)?\s*([½¼¾])?\s*(?:[x×]\s*)?([a-zA-Z][a-zA-Z ()/-]{0,30})?$/);
  const word = m?.[3]?.replace(/\(.*?\)/g, "").trim().toLowerCase();
  if (!m || !word) return null;
  const n = (m[1] ? Number(m[1]) : 0) + (m[2] ? NUMBER[m[2]] : 0) || (word.split(" ")[0] in NUMBER ? NUMBER[word.split(" ")[0]] : 0);
  const rest = !m[1] && !m[2] ? word.split(" ").slice(1).join(" ") : word;
  return n > 0 && rest ? { n, word: rest } : null;
}

/**
 * The measures to offer when changing a logged entry, and the grams it has now.
 * Entries with no weight are changed in "as logged" portions (grams 1 each).
 */
export function entryMeasure(e: { grams: number | null; quantity: string | null; measure?: Measure | null }): Measure & { base: number } {
  const grams = e.grams ? Number(e.grams) : null;
  const m = e.measure;
  if (grams && m?.units?.length) {
    const u = m.units.find((x) => x.key === m.unit);
    if (u && Math.abs(u.grams * m.amount - grams) <= Math.max(2, grams * 0.02)) return { ...m, base: grams };
    // Changed some other way since (a portion, a copy): keep the measures, work out the amount.
    const at = u ?? m.units[0];
    return { unit: at.key, amount: convert(grams, at), units: m.units, base: grams };
  }
  if (!grams) return { unit: "portion", amount: 1, units: [{ key: "portion", label: "as logged", grams: 1 }], base: 1 };
  const g = { key: "g", label: "grams", grams: 1 };
  const q = parseQuantity(e.quantity);
  if (!q || /^(g|gm|gms|grams?|ml|g whole|kcal)$/.test(q.word) || q.word.includes("portion")) return { unit: "g", amount: Math.round(grams), units: [g], base: grams };
  const word = q.n > 1 ? q.word.replace(/(?<=[a-z]{3})s$/, "") : q.word;
  return { unit: "own", amount: q.n, units: [{ key: "own", label: word, grams: round(grams / q.n) }, g], base: grams };
}
