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

import { buildCooking, buildFitness, buildFood, buildUpcoming, pruneExtras } from "@/modules/widget/extras";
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

