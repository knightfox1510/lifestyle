/**
 * Today's medicines card: doses grouped by time, late ones first, then the next time; times already done fold into
 * one line. Supplements join as one line per time ("Morning stack"). Pure; unit-tested.
 */
export type CardDose = {
  medicineId: string; name: string; strength: string | null; time: string;
  /** "2 tablets", that day's amount (dose cycles included). */
  amount: string;
  /** Instructions and the cycle step, e.g. "Empty stomach · day 11 of 14". */
  note: string | null;
  pillShape: string | null; pillColor: string | null;
  doseId: string | null; status: "taken" | "skipped" | null;
};
export type CardSupp = { supplementId: string; name: string; dose: string | null; timing: string; time: string | null; taken: boolean; pillShape: string | null; pillColor: string | null };

export type DoseGroup = { time: string; state: "late" | "now" | "later" | "done"; doses: CardDose[] };
export type SuppGroup = { timing: string; time: string | null; state: "late" | "now" | "later" | "done"; items: CardSupp[] };

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** A dose is "now" from its time to 60 minutes after, then "late". */
const stateFor = (time: string | null, now: string, done: boolean): DoseGroup["state"] => {
  if (done) return "done";
  if (!time) return "now";
  const d = toMin(now) - toMin(time);
  return d < 0 ? "later" : d <= 60 ? "now" : "late";
};
const ORDER = { late: 0, now: 1, later: 2, done: 3 } as const;

export function buildMedsCard(doses: CardDose[], supps: CardSupp[], now: string) {
  const byTime = new Map<string, CardDose[]>();
  for (const d of doses) byTime.set(d.time, [...(byTime.get(d.time) ?? []), d]);
  const groups: DoseGroup[] = [...byTime.entries()].map(([time, ds]) => ({ time, state: stateFor(time, now, ds.every((d) => d.status)), doses: ds.sort((a, b) => a.name.localeCompare(b.name)) }));
  groups.sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.time.localeCompare(b.time));

  const byTiming = new Map<string, CardSupp[]>();
  for (const s of supps) byTiming.set(s.timing, [...(byTiming.get(s.timing) ?? []), s]);
  const suppGroups: SuppGroup[] = [...byTiming.entries()].map(([timing, items]) => ({ timing, time: items[0].time, state: stateFor(items[0].time, now, items.every((i) => i.taken)), items }));
  suppGroups.sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.time ?? "99").localeCompare(b.time ?? "99"));

  const total = doses.length + supps.length;
  const done = doses.filter((d) => d.status).length + supps.filter((s) => s.taken).length;
  const late = groups.filter((g) => g.state === "late").flatMap((g) => g.doses.filter((d) => !d.status));
  // Everything late, medicines first, for the tile: "2 late · Thyronorm 07:00".
  const lateAll = [
    ...late.map((d) => ({ name: d.name, time: d.time })),
    ...suppGroups.filter((g) => g.state === "late").flatMap((g) => g.items.filter((i) => !i.taken).map((i) => ({ name: i.name, time: g.time ?? "" }))),
  ];
  return { groups, suppGroups, total, done, late, lateAll };
}
