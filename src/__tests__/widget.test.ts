import { describe, expect, it } from "vitest";
import { dayScore, rings } from "@/modules/engagement/rings";
import { bearer, looksLikeWidgetToken, parseSections, redactDose, shapeSummary, type SummaryInput } from "@/modules/widget/summary";

const base = (over: Partial<SummaryInput> = {}): SummaryInput => ({
  name: "Gaurav",
  privacy: "private",
  nowIso: "2026-12-18T08:50:00.000Z", // 14:20 in Kolkata
  date: "2026-12-18",
  now: "14:20",
  enabled: { medicines: true, food: true, checkin: true, groceries: true },
  water: { target: 2000, start: "08:00", end: "19:30" },
  day: {
    // loadDays builds these with a placeholder water target; the shaper must ignore that one.
    rings: [
      { key: "water", value: 1250, target: 1, pct: 1 },
      { key: "food", value: 2, target: 3, pct: 2 / 3 },
      { key: "meds", value: 2, target: 3, pct: 2 / 3 },
      { key: "check", value: 0, target: 1, pct: 0 },
    ],
    waterMl: 1250,
    mealsToday: ["breakfast", "lunch"],
    checkinToday: false,
    dueDoses: [{ medicineId: "m1", name: "Metformin", strength: "500 mg", time: "13:00" }, { medicineId: "m2", name: "Vitamin D", strength: null, time: "21:00" }],
    events: [{ time: "08:10", kind: "water" }, { time: "13:15", kind: "food" }],
  },
  streak: 12,
  groceries: [{ id: "g1", name: "Tomatoes", quantity: null }],
  atToday: (t) => `2026-12-18T${t}:00.000Z`,
  ...over,
});

describe("shapeSummary", () => {
  it("rebuilds the water ring against the real target", () => {
    const s = shapeSummary(base());
    expect(s.rings[0]).toEqual({ k: "water", v: 1250, t: 2000, p: 0.63 });
    expect(s.left).toBe(4);
    expect(s.closed).toBe(false);
    // The widget uses the app's own (item-weighted) score, so the phone and the app always agree.
    expect(s.score).toBe(dayScore(rings([{ key: "water", value: 1250, target: 2000 }, { key: "food", value: 2, target: 3 }, { key: "meds", value: 2, target: 3 }, { key: "check", value: 0, target: 1 }])));
  });

  it("hides medicine names unless the phone is set to show them", () => {
    const priv = shapeSummary(base());
    const dose = priv.next.find((n) => n.kind === "dose");
    expect(dose).toMatchObject({ label: "Medicine", strength: null, overdue: true, time: "13:00" });
    expect(JSON.stringify(priv)).not.toMatch(/Metformin|500 mg|Vitamin/);
    const full = shapeSummary(base({ privacy: "full" }));
    expect(full.next.find((n) => n.kind === "dose")).toMatchObject({ label: "Metformin", strength: "500 mg" });
    expect(redactDose({ name: "X", strength: "1" }, "private")).toEqual({ label: "Medicine", strength: null });
  });

  it("puts the overdue dose first and tells how far water is behind", () => {
    const s = shapeSummary(base({ day: { ...base().day, waterMl: 600 } }));
    expect(s.next[0].kind).toBe("dose");
    expect(s.next.some((n) => n.kind === "water")).toBe(true);
    expect(s.water.behind).toBeGreaterThan(0);
  });

  it("leaves out goals for modules the household switched off", () => {
    const s = shapeSummary(base({ enabled: { medicines: false, food: false, checkin: false, groceries: false } }));
    expect(s.rings.map((r) => r.k)).toEqual(["water"]);
    expect(s.next.every((n) => n.kind === "water")).toBe(true);
    expect(s.groceries).toBeUndefined();
  });

  it("asks to be refreshed at the next dose when that is within 15 minutes", () => {
    const s = shapeSummary(base({ now: "14:20", day: { ...base().day, dueDoses: [{ medicineId: "m1", name: "A", strength: null, time: "14:30" }] }, atToday: () => "2026-12-18T09:00:00.000Z" }));
    expect(s.refreshAt).toBe("2026-12-18T09:00:00.000Z");
    const far = shapeSummary(base({ day: { ...base().day, dueDoses: [] } }));
    expect(far.refreshAt).toBe("2026-12-18T09:05:00.000Z");
  });

  it("closes the day only when every goal is done", () => {
    const done = base({
      day: { ...base().day, waterMl: 2000, rings: [{ key: "food", value: 3, target: 3, pct: 1 }, { key: "meds", value: 3, target: 3, pct: 1 }, { key: "check", value: 1, target: 1, pct: 1 }], dueDoses: [] },
    });
    const s = shapeSummary(done);
    expect(s.closed).toBe(true);
    expect(s.score).toBe(100);
  });
});

describe("request helpers", () => {
  it("only accepts well-formed widget tokens", () => {
    expect(looksLikeWidgetToken(`hw_${"a".repeat(43)}`)).toBe(true);
    expect(looksLikeWidgetToken(`hth_${"a".repeat(43)}`)).toBe(false);
    expect(looksLikeWidgetToken("hw_short")).toBe(false);
    expect(looksLikeWidgetToken(`hw_${"a".repeat(40)}%20`)).toBe(false);
  });
  it("reads a bearer header", () => {
    expect(bearer("Bearer abc")).toBe("abc");
    expect(bearer("bearer abc")).toBe("abc");
    expect(bearer("Basic abc")).toBeNull();
    expect(bearer(null)).toBeNull();
  });
  it("parses the sections list and ignores unknown names", () => {
    expect([...parseSections(null)].sort()).toEqual(["arc", "groceries", "next", "rings"]);
    expect([...parseSections("rings, nope")]).toEqual(["rings"]);
    expect([...parseSections("nope")].length).toBe(4);
  });
});

import { buildCooking, buildFitness, buildFood, buildUpcoming, pruneExtras, buildGoals, buildPlan, buildChores, buildJars, buildReading } from "@/modules/widget/extras";
import type { FitnessClass, Occasion } from "@/lib/types";

describe("extra blocks", () => {
  it("totals today's food against the goal", () => {
    const f = buildFood([{ calories: 400.4, protein_g: 20, carbs_g: 50, fat_g: 10 }, { calories: 250, protein_g: null, carbs_g: 30, fat_g: 5 }], { calories: 1800, protein_g: 90 });
    expect(f).toEqual({ kcal: 650, goal: 1800, protein: 20, proteinGoal: 90, carbs: 80, fat: 15 });
    expect(buildFood([], null).goal).toBeNull();
  });

  it("lists only today's classes with their done/skipped state", () => {
    // 2026-12-18 is a Friday (5)
    const cls = [
      { id: "a", name: "Yoga", start_time: "18:00", days_of_week: [5], active: true },
      { id: "b", name: "Gym", start_time: "07:00", days_of_week: [5], active: true },
      { id: "c", name: "Swim", start_time: "08:00", days_of_week: [1], active: true },
    ] as unknown as FitnessClass[];
    const out = buildFitness(cls, [{ class_id: "b", status: "done" }], "2026-12-18");
    expect(out.classes.map((c) => [c.name, c.status])).toEqual([["Gym", "done"], ["Yoga", null]]);
  });

  it("merges what's coming up, soonest first, and caps it", () => {
    const occ = [{ id: "o", title: "Anika's birthday", kind: "birthday", month: 12, day: 20, year: 1995, recurring: true }] as unknown as Occasion[];
    const u = buildUpcoming(
      {
        maintenance: [{ title: "AC filter", next_due_on: "2026-12-17" }, { title: "No date", next_due_on: null }],
        documents: [{ title: "Passport", expires_on: "2027-01-10" }],
        subscriptions: [{ name: "Netflix", next_renewal_on: "2026-12-19" }],
        occasions: occ,
      },
      "2026-12-18",
    );
    expect(u.map((x) => [x.label, x.days])).toEqual([["AC filter", -1], ["Netflix renews", 1], ["Anika's birthday · turns 31", 2], ["Passport expires", 23]]);
    expect(buildUpcoming({ maintenance: Array.from({ length: 20 }, (_, i) => ({ title: `t${i}`, next_due_on: "2026-12-20" })) }, "2026-12-18").length).toBe(8);
  });

  it("builds tonight's plan and what's about to expire", () => {
    const c = buildCooking(
      [{ meal: "dinner", recipe_id: "r1", title: null }, { meal: "breakfast", recipe_id: null, title: "Poha" }],
      new Map([["r1", "Matki usal"]]),
      [{ name: "Spinach", expires_on: "2026-12-20" }, { name: "Rice", expires_on: "2027-03-01" }, { name: "Curd", expires_on: "2026-12-21" }],
      "2026-12-18",
    );
    expect(c.plan.map((p) => p.title)).toEqual(["Poha", "Matki usal"]);
    expect(c.expiring).toEqual([{ name: "Spinach", days: 2 }, { name: "Curd", days: 3 }]);
  });

  it("drops blocks from modules the household switched off", () => {
    const all = {
      food: { kcal: 1, goal: null, protein: 0, proteinGoal: null, carbs: 0, fat: 0 },
      weight: { kg: 60, target: 55 },
      cooking: { plan: [{ meal: "dinner", title: "X" }], expiring: [{ name: "Y", days: 1 }] },
      upcoming: [{ kind: "document" as const, label: "Passport expires", days: 3 }, { kind: "occasion" as const, label: "B", days: 5 }],
    };
    const out = pruneExtras(all, new Set(["recipes", "occasions"]));
    expect(out.food).toBeUndefined();
    expect(out.weight).toBeUndefined();
    expect(out.cooking).toEqual({ plan: [{ meal: "dinner", title: "X" }], expiring: [] });
    expect(out.upcoming?.map((u) => u.label)).toEqual(["B"]);
  });

  it("only returns extras when they are named", () => {
    expect([...parseSections(null)].sort()).toEqual(["arc", "groceries", "next", "rings"]);
    expect([...parseSections("rings,food,upcoming")].sort()).toEqual(["food", "rings", "upcoming"]);
  });
});

describe("calendar block in the summary", () => {
  const meeting = { start: "15:30", end: "17:00", startDate: "2026-12-18", endDate: "2026-12-18", allDay: false, title: "Salary review", location: null, online: true, tentative: false };
  it("is absent unless a calendar was loaded", () => {
    expect(shapeSummary(base()).calendar).toBeUndefined();
    expect(shapeSummary(base({ calendar: null })).calendar).toBeUndefined();
  });
  it("ties meetings to the day: doses, and hides titles on a private phone", () => {
    const day = { ...base().day, dueDoses: [{ medicineId: "m1", name: "Metformin", strength: "500 mg", time: "16:00" }] };
    const s = shapeSummary(base({ day, calendar: { meetings: [meeting], error: false } }));
    expect(s.calendar?.tips.some((t) => t.includes("before 3:30 pm"))).toBe(true);
    const wire = JSON.stringify(s);
    expect(wire).not.toContain("Salary");
    expect(wire).not.toContain("Metformin");
    expect(JSON.stringify(shapeSummary(base({ privacy: "full", day, calendar: { meetings: [meeting], error: false } })).calendar)).toContain("Salary review");
  });
  it("is only requested by name", () => {
    expect(parseSections(null).has("calendar" as never)).toBe(false);
    expect(parseSections("rings,calendar").has("calendar" as never)).toBe(true);
  });
});


describe("planner blocks", () => {
  const goal = (id: string, over: Partial<import("@/lib/types").Goal> = {}) =>
    ({ id, owner_id: "me", household_id: "h", scope: "personal", area: "work", title: `Goal ${id}`, why: null, start_date: "2027-01-01", due_date: null, status: "active", completed_at: null, created_at: `2027-01-0${id}`, ...over }) as import("@/lib/types").Goal;
  const step = (id: string, goal_id: string, position: number, done = false, due: string | null = null) =>
    ({ id, goal_id, title: `Step ${id}`, due_date: due, done_at: done ? "2027-01-02T00:00:00Z" : null, position, created_at: "" }) as import("@/lib/types").GoalMilestone;

  it("shows the first open step of each active goal and the overall climb", () => {
    const b = buildGoals([goal("1"), goal("2")], [step("a", "1", 0, true), step("b", "1", 1, false, "2027-01-12"), step("c", "2", 0, false)], "2027-01-10");
    expect(b.pct).toBe(25);
    expect(b.next.map((n) => [n.id, n.days])).toEqual([["b", 2], ["c", null]]);
  });

  it("lists today's tasks in clock order with untimed ones last", () => {
    const t = (id: string, start: string | null, done: boolean) =>
      ({ id, title: id, planned_start: start, est_minutes: 30, done_at: done ? "x" : null, goal_id: id === "a" ? "1" : null, created_at: id }) as import("@/lib/types").Task;
    const p = buildPlan([t("c", null, false), t("b", "14:00:00", true), t("a", "09:30:00", false)], new Map([["1", "Ship it"]]), 25);
    expect(p.tasks.map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(p.tasks[0]).toMatchObject({ start: "09:30", goal: "Ship it" });
    expect([p.done, p.total, p.focusMin]).toEqual([1, 3, 25]);
  });

  it("keeps only chores due now, most overdue first, and splits the week's points", () => {
    const c = (id: string, next: string, assigned: string | null) =>
      ({ id, name: id, emoji: null, points: 3, next_due_on: next, assigned_to: assigned, archived_at: null }) as import("@/lib/types").Chore;
    const b = buildChores([c("later", "2027-01-20", null), c("today", "2027-01-10", "me"), c("late", "2027-01-08", "her")], [{ userId: "me", points: 5 }, { userId: "her", points: 9 }], "me", "2027-01-10");
    expect(b.due.map((d) => [d.id, d.days, d.turn])).toEqual([["late", -2, "them"], ["today", 0, "you"]]);
    expect([b.weekYou, b.weekThem]).toEqual([5, 9]);
  });

  it("fills jars from their entries, hides archived ones and never reports a full jar early", () => {
    const j = (id: string, target: number, archived: string | null = null) =>
      ({ id, name: id, emoji: null, target, currency: "INR", scope: "household", archived_at: archived }) as import("@/lib/types").Jar;
    const out = buildJars([j("a", 1000), j("b", 1000), j("gone", 10, "x")], [{ jar_id: "a", amount: 999 }, { jar_id: "b", amount: 250 }, { jar_id: "gone", amount: 10 }]);
    expect(out.map((x) => [x.id, x.pct, x.shared])).toEqual([["a", 99, true], ["b", 25, true]]);
  });

  it("lists books being read with their percent", () => {
    const i = (id: string, status: "reading" | "want", page: number) => ({ id, title: id, kind: "book", status, current_page: page, total_pages: 200 }) as import("@/lib/types").LibraryItem;
    expect(buildReading([i("x", "reading", 50), i("y", "want", 0)])).toEqual([{ id: "x", title: "x", kind: "book", pct: 25, page: 50, total: 200 }]);
  });

  it("drops each block when its module is off, and only asks for them by name", () => {
    const all = { goals: { pct: 1, active: 1, done: 0, next: [] }, plan: { tasks: [], done: 0, total: 0, focusMin: 0 }, chores: { due: [], weekYou: 0, weekThem: 0 }, jars: [], reading: [] };
    expect(Object.keys(pruneExtras(all, new Set(["goals", "library"]))).sort()).toEqual(["goals", "plan", "reading"]);
    expect([...parseSections("goals,plan,chores,jars,reading,nope")].sort()).toEqual(["chores", "goals", "jars", "plan", "reading"]);
  });
});

describe("body block", () => {
  it("turns readiness into a call and keeps numbers only", async () => {
    const { buildBody } = await import("@/modules/widget/extras");
    expect(buildBody({ readiness: 78, protein: 101.6, proteinGoal: 128, kgPerWeek: -0.4, liftDays: 2 })).toEqual({ readiness: 78, call: "hard", protein: 102, proteinGoal: 128, kgPerWeek: -0.4, liftDays: 2, climb: null });
    // The goal as a climb: a third of the way from 82 to 76, next camp at 79.
    expect(buildBody({ readiness: null, protein: 0, proteinGoal: null, kgPerWeek: null, liftDays: 0, goal: { start: 82, target: 76, latest: 80, milestones: [] } }).climb).toEqual({ pct: 33, target: 76, nextCamp: 79 });
    expect(buildBody({ readiness: 40, protein: 0, proteinGoal: null, kgPerWeek: null, liftDays: 0 }).call).toBe("easy");
    expect(buildBody({ readiness: null, protein: 0, proteinGoal: null, kgPerWeek: null, liftDays: 0 }).call).toBeNull();
  });
  it("is dropped when Body is switched off", async () => {
    const { pruneExtras, buildBody } = await import("@/modules/widget/extras");
    const body = buildBody({ readiness: 60, protein: 50, proteinGoal: 120, kgPerWeek: null, liftDays: 1 });
    expect(pruneExtras({ body }, new Set(["body_recomp"])).body).toEqual(body);
    expect(pruneExtras({ body }, new Set()).body).toBeUndefined();
  });
});

describe("tasks in the widget's Next up", () => {
  const tasks = [{ id: "t1", title: "Send the Q1 deck", start: "14:30", minutes: 30, goal: null }, { id: "t2", title: "Book dentist", start: null, minutes: 15, goal: null }];
  it("leaves them out unless the app asked for tasks", () => {
    expect(shapeSummary(base()).next.some((n) => n.kind === "task")).toBe(false);
  });
  it("weaves them in, hiding titles in private mode", () => {
    const priv = shapeSummary(base({ tasks }));
    const t = priv.next.filter((n) => n.kind === "task");
    expect(t.map((n) => n.kind === "task" && n.id)).toEqual(["t1", "t2"]);
    expect(t.every((n) => n.kind === "task" && n.title === "Task")).toBe(true);
    const full = shapeSummary(base({ privacy: "full", tasks }));
    expect(full.next.find((n) => n.kind === "task")).toMatchObject({ title: "Send the Q1 deck", start: "14:30" });
  });
  it("accepts tasks as a section", () => {
    expect(parseSections("rings,next,tasks").has("tasks")).toBe(true);
  });
});

describe("body extras for the phone launcher", () => {
  it("adds verdict, goal pace, this week's record and eight weeks of results", async () => {
    const { buildBody, weekResults } = await import("@/modules/widget/extras");
    const today = "2026-12-30";
    const weights = [
      { date: "2026-12-14", value: 86.0 }, { date: "2026-12-16", value: 85.9 },
      { date: "2026-12-22", value: 85.5 }, { date: "2026-12-29", value: 85.0 },
    ];
    const lifts = [
      { performed_on: "2026-11-01", exercise: "Squat", muscle: "legs", weight_kg: 80, reps: 5 },
      { performed_on: "2026-12-28", exercise: "Squat", muscle: "legs", weight_kg: 85, reps: 5 },
    ] as never[];
    const b = buildBody({
      readiness: null, protein: 0, proteinGoal: null, kgPerWeek: -0.5, liftDays: 1,
      goal: { start: 90, target: 80, latest: 85, milestones: [], targetDate: "2027-04-30" },
      today, latest: 85, weights, lifts,
    });
    expect(b.verdict).toBe("on_track");
    expect(b.pace?.kgToGo).toBe(5);
    expect(b.pace?.status).toBe("ahead"); // 0.5 kg a week against about 0.29 needed
    expect(b.record?.exercise).toBe("Squat");
    expect(b.weeks).toHaveLength(8);
    expect(weekResults(weights, today).slice(-2)).toEqual(["W", "W"]);
    // Without "today" the block is exactly what older phones got.
    expect(buildBody({ readiness: null, protein: 0, proteinGoal: null, kgPerWeek: null, liftDays: 0 }).weeks).toBeUndefined();
  });
});
