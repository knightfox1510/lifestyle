/**
 * The alarms the Android app sets for the next two days: medicine doses (grouped by time), the day before a dose
 * cycle changes, fasting cut-offs and "leave now" for planned tests. Pure: the route loads data, this decides.
 * Times are local "YYYY-MM-DD" + "HH:MM"; the route turns them into instants in the person's time zone.
 */
import type { Medicine, MedicineDose } from "@/lib/types";
import { addDays, dayOfWeek } from "@/lib/dates";
import { doseLabel, isScheduledOn, timesOn } from "@/modules/medicines/logic";
import { doseChangeTomorrow, stepOn } from "@/modules/medicines/cycle";
import type { PlannedTest } from "@/modules/medical/planned";
import type { FitnessClass } from "@/lib/types";
import { PILL_HEX, isColor, isShape } from "@/modules/medicines/look";
import { refillInfo } from "@/modules/medicines/logic";
import { fill, type T } from "@/lib/i18n/meta";

const english: T = (text, vars) => fill(text, vars);

export type AlarmKind = "dose" | "supp" | "dose_change" | "fast" | "leave" | "class" | "family";
export type AlarmItem = {
  medicineId: string; time: string; date: string; label: string; dose: string; note: string | null;
  /** How it looks (the pill drawing on the alarm): shape name and colour hex. */
  shape: string; color: string;
  /** Stock left after this dose, and whether it's time to reorder. */
  stock: number | null; low: boolean;
  /** The last dose of a course (its end date, last time of the day). */
  last: boolean;
  /** Set on a carer's phone: whose dose it is (Taken logs it for them). */
  ownerId?: string;
  /** A supplement (medicineId is then the supplement's id): Taken ticks it, Skip leaves it. */
  supp?: boolean;
};
/** `speak`: what the alarm reads aloud, in the person's language (names left out on a private phone). */
export type PlannedAlarm = { id: string; kind: AlarmKind; date: string; time: string; title: string; body: string; items: AlarmItem[]; speak: string };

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
  classes?: FitnessClass[];
  /** Supplements due on each day with the clock time of their timing, and which are already ticked ("id|date"). */
  supplements?: { id: string; name: string; dose: string | null; time: string; dueOn: string[]; pill_shape?: string | null; pill_color?: string | null; stock_count?: number | null }[];
  suppTaken?: Set<string>;
  /** "private": no medicine names or test titles on the lock screen. */
  privacy: "private" | "full";
  days?: number;
  /** The person's language, for titles and what's read aloud. */
  tr?: T;
}): PlannedAlarm[] {
  const tr = o.tr ?? english;
  const out: Omit<PlannedAlarm, "speak">[] = [];
  const full = o.privacy === "full";
  const days = Array.from({ length: o.days ?? 2 }, (_, i) => addDays(o.today, i));
  const logged = new Set(o.doses.map((d) => `${d.medicine_id}|${d.scheduled_date}|${d.scheduled_time}`));
  const future = (date: string, time: string) => date > o.today || time >= o.now;

  for (const date of days) {
    // Doses due together ring once: "2 medicines".
    const byTime = new Map<string, AlarmItem[]>();
    for (const m of o.medicines) {
      if (!isScheduledOn(m, date)) continue;
      for (const time of timesOn(m, date)) {
        if (!future(date, time) || logged.has(`${m.id}|${date}|${time}`)) continue;
        const st = stepOn(m, date);
        const prev = stepOn(m, addDays(date, -1));
        const changed = st && prev && st.amount !== prev.amount;
        const look = m as Medicine & { pill_shape?: string | null; pill_color?: string | null };
        const last = Boolean(m.end_date && m.end_date === date && time === [...timesOn(m, date)].sort().at(-1));
        const refill = refillInfo(m, o.today);
        const item: AlarmItem = {
          medicineId: m.id,
          time,
          date,
          label: full ? [m.name, m.strength].filter(Boolean).join(" ") : tr("Medicine"),
          dose: doseLabel(m, date),
          note: [last ? tr("Last dose of the course") : null, changed ? tr("Dose changed today") : null, st ? tr("Day {d} of {n}", { d: st.day, n: st.of }) : null, full ? m.instructions : null].filter(Boolean).join(" · ") || null,
          shape: isShape(look.pill_shape) ? look.pill_shape : m.form === "capsule" ? "capsule" : m.form === "syrup" ? "liquid" : m.form === "drops" ? "drops" : m.form === "inhaler" ? "inhaler" : m.form === "injection" ? "injection" : "round",
          color: PILL_HEX[isColor(look.pill_color) ? look.pill_color : "white"],
          stock: m.stock_count === null ? null : Number(m.stock_count),
          low: Boolean(refill?.low),
          last,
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
        title: items.length === 1 ? items[0].label : tr("{n} medicines", { n: items.length }),
        body: items.length === 1 ? items[0].dose : items.map((i) => `${i.label} · ${i.dose}`).join("\n"),
        items: items.sort((a, b) => a.label.localeCompare(b.label)),
      });
    }

    // Supplements: one alarm per time (its own kind, so a phone can leave them out). The phone joins it with a
    // medicine alarm at the same minute, so the two never ring separately.
    const suppByTime = new Map<string, AlarmItem[]>();
    for (const x of o.supplements ?? []) {
      if (!x.dueOn.includes(date) || !future(date, x.time) || o.suppTaken?.has(`${x.id}|${date}`)) continue;
      suppByTime.set(x.time, [...(suppByTime.get(x.time) ?? []), {
        medicineId: x.id, time: x.time, date, supp: true,
        label: full ? x.name : tr("Supplement"), dose: x.dose ?? "", note: null,
        shape: isShape(x.pill_shape) ? x.pill_shape : "round", color: PILL_HEX[isColor(x.pill_color) ? x.pill_color : "white"],
        stock: x.stock_count == null ? null : Number(x.stock_count), low: x.stock_count != null && Number(x.stock_count) <= 3, last: false,
      }]);
    }
    for (const [time, items] of [...suppByTime.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      out.push({
        id: `supp:${date}:${time}`, kind: "supp", date, time,
        title: items.length === 1 ? items[0].label : tr("{n} supplements", { n: items.length }),
        body: items.map((i) => [i.label, i.dose].filter(Boolean).join(" · ")).join("\n"),
        items: items.sort((a, b) => a.label.localeCompare(b.label)),
      });
    }

    // The evening before a dose cycle moves to a new step.
    for (const m of o.medicines) {
      const ch = doseChangeTomorrow(m, date);
      if (!ch || !future(date, EVENING)) continue;
      const name = full ? m.name : tr("Your medicine");
      const dose = doseLabel({ ...m, dose_steps: null, dose_amount: ch.amount });
      out.push({
        id: `change:${m.id}:${ch.date}`,
        kind: "dose_change",
        date,
        time: EVENING,
        title: ch.amount === 0 ? tr("{name}: break starts tomorrow", { name }) : ch.from === 0 ? tr("{name} starts again tomorrow", { name }) : tr("{name} changes tomorrow", { name }),
        body: ch.amount === 0 ? tr("Nothing to take from tomorrow for {n} days.", { n: ch.days }) : tr("From tomorrow: {dose} per dose, for {n} days.", { dose, n: ch.days }),
        items: [],
      });
    }
  }

  // Planned tests: stop eating the night before (10 hours before the test, or 22:00), and leave on time.
  for (const t of o.tests) {
    const title = full ? t.title : tr("Your test");
    const at = t.due_time ?? "08:00";
    if (t.fasting) {
      // Never wake anyone for it: a cut-off between 22:00 and 06:00 rings at 22:00 the evening before.
      const cut = toMin(at) - FAST_HOURS * 60;
      const [date, time] = cut >= 6 * 60 ? [t.due_on, fromMin(cut)] : [addDays(t.due_on, -1), fromMin(Math.min(22 * 60, cut + 24 * 60))];
      if (days.includes(date) && future(date, time)) {
        out.push({ id: `fast:${t.id}:${t.due_on}`, kind: "fast", date, time, title: tr("Stop eating now"), body: `${tr("{title} at {time}", { title, time: at })}${t.place && full ? ` · ${t.place}` : ""}. ${tr("Water is fine.")}`, items: [] });
      }
    }
    if (t.due_time && days.includes(t.due_on)) {
      const leave = Math.max(0, toMin(t.due_time) - LEAVE_MINUTES);
      const time = fromMin(leave);
      if (future(t.due_on, time)) {
        out.push({ id: `leave:${t.id}:${t.due_on}`, kind: "leave", date: t.due_on, time, title: tr("{title} at {time}", { title, time: t.due_time }), body: `${tr("Time to get ready and leave.")}${t.place && full ? ` ${t.place}` : ""}${t.fasting ? ` ${tr("Still fasting, water only.")}` : ""}`, items: [] });
      }
    }
  }
  // Classes: when to leave (the class's own reminder time, else 30 minutes before).
  for (const c of o.classes ?? []) {
    if (!c.active) continue;
    for (const date of days) {
      if (!c.days_of_week.includes(dayOfWeek(date))) continue;
      const time = fromMin(Math.max(0, toMin(c.start_time.slice(0, 5)) - (c.remind_minutes_before ?? 30)));
      if (!future(date, time)) continue;
      out.push({ id: `class:${c.id}:${date}`, kind: "class", date, time, title: tr("{title} at {time}", { title: c.name, time: c.start_time.slice(0, 5) }), body: [`${c.duration_minutes} min`, c.location].filter(Boolean).join(" · "), items: [] });
    }
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map((a) => ({ ...a, speak: speakText(a, tr, full) }));
}

/** What the alarm says aloud: short, natural, in the person's language. */
function speakText(a: Omit<PlannedAlarm, "speak">, tr: T, full: boolean): string {
  if (a.kind === "supp") return full && a.items.length <= 3 ? `${tr("Time for your supplements")}: ${a.items.map((i) => i.label).join(", ")}.` : `${tr("Time for your supplements")}.`;
  if (a.kind !== "dose") return `${a.title}. ${a.body}`.replace(/\s+/g, " ").trim();
  // A private phone says no names out loud either.
  if (!full) return `${tr("Time for your medicine")}.`;
  // More than three at once: just how many (the screen lists them).
  const list = a.items.length > 3 ? tr("{n} medicines", { n: a.items.length }) : a.items.map((i) => tr("{dose} of {name}", { dose: i.dose, name: i.label })).join(", ");
  const last = a.items.some((i) => i.last) ? ` ${tr("Last dose of the course")}.` : "";
  return `${tr("Time for your medicine")}: ${list}.${last}`;
}
