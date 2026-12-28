/** "This week": strength sessions, protein days and water days, counted from what's logged. Pure. */
export type WeekRow = { key: "strength" | "protein" | "water"; done: number; target: number };

export function thisWeekRows(o: {
  /** Monday to today (YYYY-MM-DD). */
  days: string[];
  strength: { target: number; dates: string[] } | null;
  protein: { goal: number; byDay: Record<string, number> } | null;
  water: { goal: number; byDay: Record<string, number> } | null;
}): WeekRow[] {
  const hit = (x: { goal: number; byDay: Record<string, number> }) => o.days.filter((d) => (x.byDay[d] ?? 0) >= x.goal).length;
  const rows: WeekRow[] = [];
  if (o.strength) rows.push({ key: "strength", done: new Set(o.strength.dates.filter((d) => o.days.includes(d))).size, target: o.strength.target });
  if (o.protein) rows.push({ key: "protein", done: hit(o.protein), target: 5 });
  // Water on its own isn't worth a card; it joins when there's training or protein to count.
  if (o.water && rows.length) rows.push({ key: "water", done: hit(o.water), target: 6 });
  return rows;
}
