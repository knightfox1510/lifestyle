import { describe, expect, it } from "vitest";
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
    expect(s.score).toBe(Math.round(((0.625 + 2 / 3 + 2 / 3 + 0) / 4) * 100));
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
