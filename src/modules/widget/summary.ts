/**
 * Pure shaping of the phone-widget summary: what a home-screen or lock-screen
 * widget needs in one small JSON. No I/O here, so it is cheap to test.
 * The contract is documented in docs/WIDGETS.md; bump `v` when it changes shape.
 */
import { EXTRA_SECTIONS, pruneExtras, type ExtraSection, type Extras } from "@/modules/widget/extras";
import { buildCalendarBlock, type CalendarBlock } from "@/modules/calendar/block";
import type { Meeting } from "@/modules/calendar/ics";
import { dayClosed, dayScore, nextUp, rings, waterPace, withTasks, type Ring, type RingInput, type RingKey, type TodayTask } from "@/modules/engagement/rings";

export type WidgetPrivacy = "private" | "full";

export type WidgetNext =
  | { kind: "dose"; medicineId: string; time: string; overdue: boolean; label: string; strength: string | null }
  | { kind: "water"; ml: number; target: number; behind: number }
  | { kind: "meal"; meal: "breakfast" | "lunch" | "dinner" }
  | { kind: "check" }
  /** Only for clients that ask for `?sections=tasks` (older apps would misread it). */
  | { kind: "task"; id: string; title: string; start: string | null; overdue: boolean };

export type WidgetSummary = Extras & {
  v: 1;
  generatedAt: string;
  /** Ask again at this time at the latest (next dose, or 15 min). Widgets should schedule their refresh from it. */
  refreshAt: string;
  date: string;
  now: string;
  name: string;
  privacy: WidgetPrivacy;
  /** 0–100, average of today's goals. */
  score: number;
  closed: boolean;
  left: number;
  streak: number | null;
  rings: { k: RingKey; v: number; t: number; p: number }[];
  water: { ml: number; target: number; behind: number };
  next: WidgetNext[];
  arc: { t: string; k: "water" | "food" | "meds" | "check" }[];
  groceries?: { open: number; items: { id: string; name: string; qty: string | null }[] };
  /** Present only when asked for and a work calendar is connected. */
  calendar?: CalendarBlock;
};

export type SummaryInput = {
  name: string;
  privacy: WidgetPrivacy;
  nowIso: string;
  date: string;
  /** "HH:MM" in the person's timezone. */
  now: string;
  enabled: { medicines: boolean; food: boolean; checkin: boolean; groceries: boolean };
  water: { target: number; start: string; end: string };
  day: {
    rings: Ring[];
    waterMl: number;
    mealsToday: string[];
    checkinToday: boolean;
    dueDoses: { medicineId: string; name: string; strength: string | null; time: string }[];
    events: { time: string; kind: "water" | "food" | "meds" | "check" }[];
  };
  streak: number | null;
  groceries?: { id: string; name: string; quantity: string | null }[];
  /** Work meetings for today; null/absent when no calendar is connected or it wasn't asked for. */
  calendar?: { meetings: Meeting[]; error: boolean } | null;
  /** Optional blocks (food, weight, steps, cooking, fitness, upcoming), already loaded. */
  extras?: Extras;
  /** Modules the household has on, used to drop extras from switched-off ones. */
  enabledModules?: Set<string>;
  /** Today's open planned tasks, when the client asked for `tasks` and Goals is on. */
  tasks?: TodayTask[];
  /** Resolves a local "HH:MM" today to an ISO instant (needs the timezone, so it is passed in). */
  atToday: (time: string) => string;
};

/** Medicines are health data: in "private" mode only a generic label leaves the server. */
export function redactDose(d: { name: string; strength: string | null }, privacy: WidgetPrivacy) {
  return privacy === "full" ? { label: d.name, strength: d.strength } : { label: "Medicine", strength: null };
}

const KEEP: Record<RingKey, keyof SummaryInput["enabled"] | null> = { water: null, food: "food", meds: "medicines", check: "checkin" };

export function shapeSummary(i: SummaryInput): WidgetSummary {
  // loadDays builds rings with a placeholder water target, so rebuild: water + the enabled goals.
  const others: RingInput[] = i.day.rings
    .filter((r) => r.key !== "water" && (KEEP[r.key] === null || i.enabled[KEEP[r.key]!]))
    .map(({ key, value, target }) => ({ key, value, target }));
  const rs = rings([{ key: "water", value: i.day.waterMl, target: i.water.target }, ...others]);

  const base = nextUp(
    {
      now: i.now,
      dueDoses: i.enabled.medicines ? i.day.dueDoses : [],
      water: { ml: i.day.waterMl, target: i.water.target, start: i.water.start, end: i.water.end },
      mealsLogged: i.enabled.food ? i.day.mealsToday : null,
      checkinDone: i.enabled.checkin ? i.day.checkinToday : null,
    },
    4,
  );
  // With tasks, the widget gets the same one list as Today (a little longer, since tasks join it).
  const items = i.tasks ? withTasks(base, i.tasks, i.now, 6) : base;
  // Supplements aren't part of the widget contract yet; v1 clients only know doses, water, meals and the check-in.
  const next: WidgetNext[] = items.flatMap((it): WidgetNext[] => {
    if (it.kind === "supplement") return [];
    // Task titles can be work details: "private" mode sends a generic label, like meeting titles.
    if (it.kind === "task") return [{ kind: "task", id: it.taskId, title: i.privacy === "full" ? it.title : "Task", start: it.start, overdue: it.overdue }];
    if (it.kind === "dose") return [{ kind: "dose", medicineId: it.medicineId, time: it.time, overdue: it.overdue, ...redactDose(it, i.privacy) }];
    if (it.kind === "water") return [{ kind: "water", ml: it.ml, target: it.target, behind: it.behind }];
    return [it];
  });

  const upcoming = i.enabled.medicines
    ? i.day.dueDoses.map((d) => d.time).filter((t) => t > i.now).sort()[0]
    : undefined;
  const soon = new Date(new Date(i.nowIso).getTime() + 15 * 60_000).toISOString();
  const doseAt = upcoming ? i.atToday(upcoming) : null;
  const refreshAt = doseAt && doseAt < soon ? doseAt : soon;

  const behind = Math.max(0, waterPace(i.now, i.water.start, i.water.end, i.water.target) - i.day.waterMl);
  return {
    v: 1,
    generatedAt: i.nowIso,
    refreshAt,
    date: i.date,
    now: i.now,
    name: i.name,
    privacy: i.privacy,
    score: dayScore(rs),
    closed: dayClosed(rs),
    left: rs.filter((r) => r.pct < 1).length,
    streak: i.streak,
    rings: rs.map((r) => ({ k: r.key, v: r.value, t: r.target, p: Math.round(r.pct * 100) / 100 })),
    water: { ml: i.day.waterMl, target: i.water.target, behind },
    next,
    arc: i.day.events.slice(-40).map((e) => ({ t: e.time, k: e.kind })),
    ...(i.enabled.groceries && i.groceries
      ? { groceries: { open: i.groceries.length, items: i.groceries.slice(0, 10).map((g) => ({ id: g.id, name: g.name, qty: g.quantity })) } }
      : {}),
    ...(i.calendar
      ? {
          calendar: buildCalendarBlock(
            i.calendar.meetings,
            i.calendar.error,
            {
              date: i.date,
              nowTime: i.now,
              dueDoses: i.enabled.medicines ? i.day.dueDoses : [],
              mealsLogged: i.day.mealsToday,
              waterBehind: behind >= 500,
              workouts: (i.extras?.fitness?.classes ?? []).filter((c) => c.status === null).map((c) => ({ name: c.name, time: c.time.slice(0, 5) })),
            },
            i.privacy,
          ),
        }
      : {}),
    ...(i.extras ? pruneExtras(i.extras, i.enabledModules ?? new Set()) : {}),
  };
}

/** Which blocks the caller wants. Skipping one skips its queries, which is what keeps a refresh quick. */
export const WIDGET_SECTIONS = ["rings", "next", "arc", "groceries"] as const;
export type WidgetSection = (typeof WIDGET_SECTIONS)[number] | ExtraSection | "calendar" | "tasks";
const ALL_SECTIONS: readonly string[] = [...WIDGET_SECTIONS, ...EXTRA_SECTIONS, "calendar", "tasks"];

/** No list = the four base blocks (the quick default). Extras (food, weight, …) only come when named. */
export function parseSections(raw: string | null): Set<WidgetSection> {
  const base = new Set<WidgetSection>(WIDGET_SECTIONS);
  if (!raw) return base;
  const asked = raw.split(",").map((s) => s.trim()).filter((s): s is WidgetSection => ALL_SECTIONS.includes(s));
  return asked.length ? new Set(asked) : base;
}

export function extraSections(sections: Set<WidgetSection>): Set<ExtraSection> {
  return new Set([...sections].filter((s): s is ExtraSection => (EXTRA_SECTIONS as readonly string[]).includes(s)));
}

export const WIDGET_TOKEN_PREFIX = "hw_";

/** Cheap shape check before touching the database. */
export function looksLikeWidgetToken(t: string) {
  return t.startsWith(WIDGET_TOKEN_PREFIX) && t.length >= 30 && t.length <= 120 && /^[A-Za-z0-9_-]+$/.test(t);
}

export function bearer(header: string | null) {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  return m ? m[1] : null;
}
