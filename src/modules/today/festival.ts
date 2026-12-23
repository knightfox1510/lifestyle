/**
 * Festival skies on Today: Christmas (with New Year) and Diwali.
 * Dates are local dates ("YYYY-MM-DD"). Diwali moves with the lunar calendar, so its main day
 * (Lakshmi Puja) is listed per year; the sky shows from Dhanteras to Bhai Dooj.
 */
export type Festival = "christmas" | "diwali";
export const FESTIVALS: readonly Festival[] = ["christmas", "diwali"];
export const isFestival = (v: unknown): v is Festival => v === "christmas" || v === "diwali";

/** Lakshmi Puja (Drik Panchang, New Delhi). Add a year when its date is settled. */
export const DIWALI: Record<number, string> = {
  2025: "2025-10-20",
  2026: "2026-11-08",
  2027: "2027-10-29",
  2028: "2028-10-17",
  2029: "2029-11-05",
};

/** Off with this cookie set to "off"; on by default. */
export const FESTIVE_COOKIE = "hearth_festive";

const dayNumber = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86400000;

export function festivalOn(date: string): Festival | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const y = Number(date.slice(0, 4));
  const md = date.slice(5);
  // Christmas week through New Year's Day.
  if (md >= "12-20" || md === "01-01") return "christmas";
  const diwali = DIWALI[y];
  if (diwali) {
    const gap = dayNumber(date) - dayNumber(diwali);
    if (gap >= -2 && gap <= 2) return "diwali";
  }
  return null;
}
