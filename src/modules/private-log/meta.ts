import { addDays } from "@/lib/dates";
import { DRINK_BY_ID, KIND_ICON, alcoholFromCalories, drinkInText } from "@/modules/alcohol/drinks";

export const PRIVATE_KINDS = ["alcohol", "intimacy", "solo", "smoking", "cannabis", "other"] as const;
export type PrivateKind = (typeof PRIVATE_KINDS)[number];

export type PrivateLog = {
  id: string;
  owner_id: string;
  kind: PrivateKind;
  detail: string | null;
  amount: number | null;
  occurred_on: string;
  notes: string | null;
  created_at: string;
  /** Measured drinks: total volume, strength, grams of alcohol, empty kcal and mixer. Older entries have none. */
  volume_ml?: number | null;
  abv?: number | null;
  alcohol_g?: number | null;
  kcal?: number | null;
  mixer?: string | null;
  /** A drink logged in Food (not saved here): counted in the log, marked "From Food". */
  fromFood?: boolean;
};

/**
 * What can be logged. `amount` is what the number means (standard drinks,
 * cigarettes); kinds without one are just "it happened".
 */
export const PRIVATE_META: Record<PrivateKind, { label: string; icon: string; details: { key: string; label: string; drinks?: number }[]; amount?: { unit: string; step: number; default: number } }> = {
  alcohol: {
    label: "Drinks",
    icon: "🍷",
    // A rough standard-drink count for a typical Indian serving (1 standard drink ≈ 10 g alcohol).
    details: [
      { key: "beer", label: "Beer (pint / 330 ml)", drinks: 1.5 },
      { key: "strong_beer", label: "Strong beer (500 ml)", drinks: 3 },
      { key: "wine", label: "Wine (glass)", drinks: 1.5 },
      { key: "spirits", label: "Peg (30 ml)", drinks: 1 },
      { key: "large_peg", label: "Large peg (60 ml)", drinks: 2 },
      { key: "cocktail", label: "Cocktail", drinks: 2 },
    ],
    amount: { unit: "standard drinks", step: 0.5, default: 1 },
  },
  intimacy: {
    label: "Intimacy",
    icon: "💞",
    details: [
      { key: "cuddle", label: "Cuddles" },
      { key: "kiss", label: "Kissing" },
      { key: "massage", label: "Massage" },
      { key: "sex", label: "Sex" },
    ],
  },
  solo: { label: "Solo", icon: "🫧", details: [] },
  smoking: { label: "Smoking", icon: "🚬", details: [{ key: "cigarette", label: "Cigarettes" }, { key: "vape", label: "Vape" }, { key: "hookah", label: "Hookah" }], amount: { unit: "count", step: 1, default: 1 } },
  cannabis: { label: "Cannabis", icon: "🌿", details: [] },
  other: { label: "Other", icon: "📝", details: [] },
};

export const detailLabel = (kind: PrivateKind, detail: string | null) =>
  detail ? (kind === "alcohol" ? DRINK_BY_ID.get(detail)?.name : undefined) ?? PRIVATE_META[kind].details.find((d) => d.key === detail)?.label ?? detail : null;

/** The icon for an entry: a drink's own (🍺, 🥃…) when it's one from the drinks list. */
export const entryIcon = (l: Pick<PrivateLog, "kind" | "detail">) => (l.kind === "alcohol" && l.detail && DRINK_BY_ID.get(l.detail) ? KIND_ICON[DRINK_BY_ID.get(l.detail)!.kind] : PRIVATE_META[l.kind].icon);

/** Grams of alcohol in an entry: measured, else 10 g per standard drink. */
export const alcoholGramsOf = (l: Pick<PrivateLog, "kind" | "detail" | "amount" | "alcohol_g">) => (l.kind !== "alcohol" ? 0 : l.alcohol_g != null ? Number(l.alcohol_g) : drinksOf(l) * 10);

/**
 * Drinks logged in Food ("2 Kingfisher Strong", "glass of red wine"): counted in the private log too, from their
 * calories, so someone who tracks drinks in Food still sees standard drinks and alcohol-free days here.
 */
export function drinksFromFood(entries: { id: string; description: string; calories: number | null; day: string; created_at: string }[], ownerId: string): PrivateLog[] {
  const out: PrivateLog[] = [];
  for (const e of entries) {
    const d = drinkInText(e.description);
    if (!d || !e.calories || d.abv < 1) continue;
    const g = alcoholFromCalories(d, e.calories);
    if (g <= 0) continue;
    out.push({ id: `food-${e.id}`, owner_id: ownerId, kind: "alcohol", detail: d.id, amount: Math.max(0.1, Math.round(g) / 10), occurred_on: e.day, notes: e.description, created_at: e.created_at, alcohol_g: g, kcal: e.calories, fromFood: true });
  }
  return out;
}

/** Standard drinks for a logged drink: the amount if given, else the serving's usual count. */
export const drinksOf = (l: Pick<PrivateLog, "kind" | "detail" | "amount">) =>
  l.kind !== "alcohol" ? 0 : Number(l.amount ?? PRIVATE_META.alcohol.details.find((d) => d.key === l.detail)?.drinks ?? 1);

export type PrivateSummary = {
  kind: PrivateKind;
  /** Times logged in the period (days for "it happened" kinds). */
  days: number;
  entries: number;
  /** Standard drinks / cigarettes. */
  amount: number;
};

/** Totals per kind in [from, to] and alcohol-free days. */
export function summarise(logs: Pick<PrivateLog, "kind" | "detail" | "amount" | "occurred_on">[], from: string, to: string) {
  const inRange = logs.filter((l) => l.occurred_on >= from && l.occurred_on <= to);
  const by: PrivateSummary[] = PRIVATE_KINDS.map((kind) => {
    const rows = inRange.filter((l) => l.kind === kind);
    return {
      kind,
      entries: rows.length,
      days: new Set(rows.map((r) => r.occurred_on)).size,
      amount: Math.round(rows.reduce((a, r) => a + (kind === "alcohol" ? drinksOf(r) : Number(r.amount ?? 1)), 0) * 10) / 10,
    };
  }).filter((s) => s.entries > 0);
  const span = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;
  const drinkDays = new Set(inRange.filter((l) => l.kind === "alcohol").map((l) => l.occurred_on)).size;
  return { by, alcoholFreeDays: span - drinkDays, span };
}

/** Drinks per week for the last n weeks (Mon–Sun), oldest first. */
export function drinksPerWeek(logs: Pick<PrivateLog, "kind" | "detail" | "amount" | "occurred_on">[], weekStart: string, n: number) {
  return Array.from({ length: n }, (_, i) => {
    const s = addDays(weekStart, -7 * (n - 1 - i));
    const e = addDays(s, 6);
    return { week: s, drinks: Math.round(logs.filter((l) => l.occurred_on >= s && l.occurred_on <= e).reduce((a, l) => a + drinksOf(l), 0) * 10) / 10 };
  });
}
