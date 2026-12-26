/**
 * "Alert family" on chosen items: turns the owner's planned alarms into alarms for one family member (the watcher).
 * 'ring_with' rings at the same time; 'if_late' rings `after` minutes later, and only while the item is still not
 * marked (the plan never lists marked doses; the phone checks again just before ringing). Pure.
 */
import type { AlarmItem, PlannedAlarm } from "./plan";
import { fill, type T } from "@/lib/i18n/meta";

export type WatchKind = "medicine" | "supplement" | "test";
export type Watch = { item_kind: WatchKind; item_id: string; mode: "ring_with" | "if_late"; after_min: number };

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const english: T = (text, vars) => fill(text, vars);

/** Which alarm items (or which test alarm) a watch is about. */
function picks(a: PlannedAlarm, w: Watch): AlarmItem[] | "whole" | null {
  if (w.item_kind === "test") return (a.kind === "fast" || a.kind === "leave") && a.id.startsWith(`${a.kind}:${w.item_id}:`) ? "whole" : null;
  if (a.kind !== "dose" && a.kind !== "supp") return null;
  const items = a.items.filter((i) => i.medicineId === w.item_id && Boolean(i.supp) === (w.item_kind === "supplement"));
  return items.length ? items : null;
}

export function watchAlarms(o: {
  /** The owner's plan, made with now = "00:00" so today's earlier, still unmarked doses are in it. */
  planned: PlannedAlarm[];
  watches: Watch[];
  ownerId: string;
  ownerName: string;
  today: string;
  /** The time now where the owner is: nothing that would already have rung is returned. */
  now: string;
  /** Whether the watcher may log it for the owner (write access to that section): then Taken works on their phone. */
  canLog: (kind: WatchKind) => boolean;
  tr?: T;
}): PlannedAlarm[] {
  const tr = o.tr ?? english;
  const out = new Map<string, PlannedAlarm>();
  for (const a of o.planned) {
    for (const w of o.watches) {
      const got = picks(a, w);
      if (!got) continue;
      const late = w.mode === "if_late" && w.item_kind !== "test";
      const at = toMin(a.time) + (late ? w.after_min : 0);
      if (at >= 24 * 60) continue; // never past midnight
      const time = fromMin(at);
      if (a.date === o.today && time < o.now) continue;
      const id = `watch:${o.ownerId}:${late ? `late${w.after_min}` : "with"}:${a.id}`;
      const prev = out.get(id);
      const items = got === "whole" ? [] : [...(prev?.items ?? []), ...got.map((i) => ({ ...i, ownerId: o.canLog(w.item_kind) ? o.ownerId : undefined }))];
      const labels = got === "whole" ? [] : items.map((i) => i.label);
      const what = got === "whole" ? a.title : labels.length === 1 ? labels[0] : labels.join(", ");
      const loggable = items.length > 0 && items.every((i) => i.ownerId);
      out.set(id, {
        id,
        // Someone who can't log it for the owner gets a plain heads-up (OK / Snooze), not Taken.
        kind: got === "whole" ? a.kind : loggable ? a.kind : "family",
        date: a.date,
        time,
        title: late ? tr("{name} hasn't marked {what} yet", { name: o.ownerName, what }) : tr("{what} (for {name})", { name: o.ownerName, what }),
        body: late ? tr("Due at {time}. A quick call might help.", { time: a.time }) : got === "whole" ? a.body : items.map((i) => [i.label, i.dose].filter(Boolean).join(" · ")).join("\n"),
        items: loggable ? items : [],
        speak: late ? `${tr("{name} hasn't marked {what} yet", { name: o.ownerName, what })}.` : `${tr("For {name}", { name: o.ownerName })}. ${what}.`,
      } as PlannedAlarm);
    }
  }
  return [...out.values()].sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
}
