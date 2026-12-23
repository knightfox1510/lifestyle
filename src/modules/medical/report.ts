import type { LabFlag, LabResult } from "@/lib/types";
import { byMarker } from "@/modules/medical/labs";

/**
 * The blood report: the latest result of each marker, grouped by the part of the body it speaks for,
 * with where each value sits in its range. Pure, so it's tested without a database.
 */
export type SystemKey = "heart" | "blood" | "sugar" | "thyroid" | "liver" | "kidneys" | "bones" | "inflammation";
export type Tone = "good" | "low" | "high";

export const SYSTEMS: { key: SystemKey; label: string; about: string; match: RegExp }[] = [
  { key: "heart", label: "Heart", about: "Cholesterol and fats in the blood", match: /cholesterol|\bldl\b|\bhdl\b|triglycer|vldl|lipoprotein|\bapo/i },
  { key: "sugar", label: "Sugar", about: "Blood sugar, over days and months", match: /glucose|hba1c|\ba1c\b|glycated|insulin|\bfbs\b|\bppbs\b|\brbs\b/i },
  { key: "blood", label: "Blood", about: "Haemoglobin, cells and iron", match: /h(a)?emoglobin|\bhb\b|\brbc\b|\bwbc\b|platelet|h(a)?ematocrit|\bpcv\b|\bmcv\b|\bmch|ferritin|\biron\b|tibc|transferrin|\besr\b/i },
  { key: "thyroid", label: "Thyroid", about: "The gland that sets your pace", match: /\btsh\b|\bt3\b|\bt4\b|thyro/i },
  { key: "liver", label: "Liver", about: "Liver enzymes and proteins", match: /\balt\b|\bast\b|sgpt|sgot|\bggt\b|bilirubin|alkaline|albumin|globulin|total protein/i },
  { key: "kidneys", label: "Kidneys", about: "How well they filter", match: /creatinine|egfr|\burea\b|\bbun\b|uric|sodium|potassium|chloride|urine|microalbumin/i },
  { key: "bones", label: "Bones & vitamins", about: "Vitamin D, B12, calcium and minerals", match: /vitamin|25.?oh|\bd3\b|\bb.?12\b|cobalamin|folate|folic|calcium|phosph|magnesium|zinc/i },
  { key: "inflammation", label: "Inflammation", about: "Signs the body is fighting something", match: /\bcrp\b|hs.?crp|homocysteine|\bil.?6\b/i },
];

export const systemOf = (marker: string): SystemKey | null => SYSTEMS.find((s) => s.match.test(marker))?.key ?? null;

export const toneOf = (flag: LabFlag | null): Tone | null => (flag === null ? null : flag === "normal" ? "good" : flag === "low" ? "low" : "high");

export type MarkerRow = { latest: LabResult; history: LabResult[]; tone: Tone | null; position: number | null };
export type SystemReport = { key: SystemKey; label: string; about: string; rows: MarkerRow[]; tone: Tone | null; headline: MarkerRow };

/**
 * Where a value sits on a bar whose middle 50% is the reference range (0 = far left, 1 = far right).
 * With only a high limit, the range is the left two thirds; with only a low one, the right two thirds.
 */
export function rangePosition(value: number, low: number | null, high: number | null): number | null {
  const clamp = (x: number) => Math.max(0.02, Math.min(0.98, x));
  if (low !== null && high !== null && high > low) return clamp(0.25 + ((value - low) / (high - low)) * 0.5);
  if (high !== null && high > 0) return clamp((value / high) * (2 / 3));
  if (low !== null && low > 0) return clamp(1 / 3 + ((value - low) / low) * (2 / 3) * 0.5);
  return null;
}

/** Out of range beats in range: high first, then low. */
const rank = (t: Tone | null) => (t === "high" ? 3 : t === "low" ? 2 : t === "good" ? 1 : 0);

export function bloodReport(results: LabResult[]) {
  const groups = byMarker(results);
  const latestDate = groups.reduce((d, g) => (g[0].test_date > d ? g[0].test_date : d), "");
  const systems = new Map<SystemKey, MarkerRow[]>();
  for (const g of groups) {
    const key = systemOf(g[0].marker);
    if (!key) continue;
    const latest = g[0];
    const position = latest.value !== null ? rangePosition(Number(latest.value), latest.ref_low, latest.ref_high) : null;
    systems.set(key, [...(systems.get(key) ?? []), { latest, history: [...g].reverse(), tone: toneOf(latest.flag), position }]);
  }
  const report: SystemReport[] = SYSTEMS.filter((s) => systems.has(s.key)).map((s) => {
    const rows = systems.get(s.key)!.sort((a, b) => rank(b.tone) - rank(a.tone) || a.latest.marker.localeCompare(b.latest.marker));
    return { key: s.key, label: s.label, about: s.about, rows, tone: rows.reduce<Tone | null>((t, r) => (rank(r.tone) > rank(t) ? r.tone : t), null), headline: rows[0] };
  });
  const flagged = groups.filter((g) => g[0].flag);
  const inRange = flagged.filter((g) => g[0].flag === "normal").length;
  return {
    latestDate,
    tested: groups.length,
    inRange,
    toWatch: flagged.length - inRange,
    percent: flagged.length ? Math.round((inRange / flagged.length) * 100) : null,
    systems: report,
  };
}
