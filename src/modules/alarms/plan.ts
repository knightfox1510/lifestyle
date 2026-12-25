/**
 * The alarms the Android app sets for the next two days: medicine doses (grouped by time), the day before a dose
 * cycle changes, fasting cut-offs and "leave now" for planned tests. Pure: the route loads data, this decides.
 * Times are local "YYYY-MM-DD" + "HH:MM"; the route turns them into instants in the person's time zone.
 */
import type { Medicine, MedicineDose } from "@/lib/types";
import { addDays } from "@/lib/dates";
import { doseLabel, isScheduledOn } from "@/modules/medicines/logic";
import { doseChangeTomorrow, stepOn } from "@/modules/medicines/cycle";
import type { PlannedTest } from "@/modules/medical/planned";

export type AlarmKind = "dose" | "dose_change" | "fast" | "leave";
export type AlarmItem = { medicineId: string; time: string; date: string; label: string; dose: string; note: string | null };
export type PlannedAlarm = { id: string; kind: AlarmKind; date: string; time: string; title: string; body: string; items: AlarmItem[] };

/** When the dose-change and fasting alarms ring if nothing better is known. */
export const EVENING = "20:00";
const FAST_HOURS = 10;
const LEAVE_MINUTES = 45;

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function planAlarms(o: {
  today: string;
  now: string; // HH:MM, local
  medicines: Medicine[];
  doses: Pick<MedicineDose, "medicine_id" | "scheduled_date" | "scheduled_time">[];
  tests: PlannedTest[];
  /** "private": no medicine names or test titles on the lock screen. */
  privacy: "private" | "full";
  days?: number;
}): PlannedAlarm[] {
  const out: PlannedAlarm[] = [];
  const full = o.privacy === "full";
  const days = Array.from({ length: o.days ?? 2 }, (_, i) => addDays(o.today, i));
  const logged = new Set(o.doses.map((d) => `${d.medicine_id}|${d.scheduled_date}|${d.scheduled_time}`));
  const future = (date: string, time: string) => date > o.today || time >= o.now;

  for (const date of days) {
    // Doses due together ring once: "2 medicines".
    const byTime = new Map<string, AlarmItem[]>();
    for (const m of o.medicines) {
      if (!isScheduledOn(m, date)) continue;
      for (const time of m.times) {
        if (!future(date, time) || logged.has(`${m.id}|${date}|${time}`)) continue;
        const st = stepOn(m, date);
        const prev = stepOn(m, addDays(date, -1));
        const changed = st && prev && st.amount !== prev.amount;
        const item: AlarmItem = {
          medicineId: m.id,
          time,
          date,
          label: full ? [m.name, m.strength].filter(Boolean).join(" ") : "Medicine",
          dose: doseLabel(m, date),
          note: [changed ? "Dose changed today" : null, st ? `Day ${st.day} of ${st.of}` : null, full ? m.instructions : null].filter(Boolean).join(" · ") || null,
        };
        byTime.set(time, [...(byTime.get(time) ?? []), item]);
      }
    }
    for (const [time, items] of [...byTime.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      out.push({
        id: `dose:${date}:${time}`,
        kind: "dose",
        date,
        time,
        title: items.length === 1 ? items[0].label : `${items.length} medicines`,
        body: items.length === 1 ? items[0].dose : items.map((i) => `${i.label} · ${i.dose}`).join("\n"),
        items: items.sort((a, b) => a.label.localeCompare(b.label)),
      });
    }

    // The evening before a dose cycle moves to a new step.
    for (const m of o.medicines) {
      const ch = doseChangeTomorrow(m, date);
      if (!ch || !future(date, EVENING)) continue;
      const name = full ? m.name : "Your medicine";
      const dose = doseLabel({ ...m, dose_steps: null, dose_amount: ch.amount });
      out.push({
        id: `change:${m.id}:${ch.date}`,
        kind: "dose_change",
        date,
        time: EVENING,
        title: ch.amount === 0 ? `${name}: break from tomorrow` : ch.from === 0 ? `${name} starts again tomorrow` : `${name} changes tomorrow`,
        body: ch.amount === 0 ? `Nothing to take for ${ch.days} days.` : `From tomorrow: ${dose} per dose, for ${ch.days} days.`,
        items: [],
      });
    }
  }

  // Planned tests: stop eating the night before (10 hours before the test, or 22:00), and leave on time.
  for (const t of o.tests) {
    const title = full ? t.title : "Your test";
    const at = t.due_time ?? "08:00";
    if (t.fasting) {
      // Never wake anyone for it: a cut-off between 22:00 and 06:00 rings at 22:00 the evening before.
      const cut = toMin(at) - FAST_HOURS * 60;
      const [date, time] = cut >= 6 * 60 ? [t.due_on, fromMin(cut)] : [addDays(t.due_on, -1), fromMin(Math.min(22 * 60, cut + 24 * 60))];
      if (days.includes(date) && future(date, time)) {
        out.push({ id: `fast:${t.id}:${t.due_on}`, kind: "fast", date, time, title: `Stop eating now`, body: `${title} at ${at}${t.place && full ? ` · ${t.place}` : ""}. Water is fine.`, items: [] });
      }
    }
    if (t.due_time && days.includes(t.due_on)) {
      const leave = Math.max(0, toMin(t.due_time) - LEAVE_MINUTES);
      const time = fromMin(leave);
      if (future(t.due_on, time)) {
        out.push({ id: `leave:${t.id}:${t.due_on}`, kind: "leave", date: t.due_on, time, title: `${title} at ${t.due_time}`, body: `Time to get ready and leave${t.place && full ? ` for ${t.place}` : ""}.${t.fasting ? " Still fasting: water only." : ""}`, items: [] });
      }
    }
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
