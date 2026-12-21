import { describe, expect, it } from "vitest";
import { QUICK_ADD, balance, formatMoney, jarFillY, jarPace, jarPct } from "@/modules/jars/logic";

const e = (amount: number, entry_date: string) => ({ amount, entry_date });

describe("jar maths", () => {
  it("adds deposits and withdrawals, to the paisa", () => {
    expect(balance([e(10000, "2026-12-01"), e(-2500.5, "2026-12-02"), e(0.25, "2026-12-03")])).toBe(7499.75);
    expect(balance([])).toBe(0);
  });
  it("is only 100% when really full, and never negative", () => {
    expect(jarPct(0, 300000)).toBe(0);
    expect(jarPct(186000, 300000)).toBe(62);
    expect(jarPct(299999, 300000)).toBe(99);
    expect(jarPct(300000, 300000)).toBe(100);
    expect(jarPct(350000, 300000)).toBe(100);
    expect(jarPct(-5, 300000)).toBe(0);
    expect(jarPct(5, 0)).toBe(0);
  });
  it("draws the level between the base and the neck", () => {
    expect(jarFillY(0)).toBe(142);
    expect(jarFillY(100)).toBe(30);
    expect(jarFillY(50)).toBe(86);
  });
  it("formats rupees the Indian way, without needless decimals", () => {
    expect(formatMoney(186000)).toBe("₹1,86,000");
    expect(formatMoney(1234.5)).toBe("₹1,234.5");
    expect(QUICK_ADD).toEqual([1000, 5000, 10000]);
  });
});

describe("jarPace", () => {
  const today = "2026-12-21";
  it("is funded once the target is reached", () => {
    expect(jarPace({ entries: [e(100, "2026-12-01")], target: 100, targetDate: null, today })).toEqual({ state: "funded" });
  });
  it("has no estimate without recent deposits, but still says what is needed per month", () => {
    const r = jarPace({ entries: [e(5000, "2026-01-01")], target: 100000, targetDate: "2027-06-21", today });
    expect(r.state).toBe("no-data");
    expect(r.state === "no-data" && r.needPerMonth).toBeGreaterThan(10000);
  });
  it("projects the fill date from the last 90 days and compares it to the target date", () => {
    const entries = [e(30000, "2026-10-25"), e(30000, "2026-11-25"), e(30000, "2026-12-15")]; // 90k in ~3 months = ~30k/month
    const fast = jarPace({ entries, target: 180000, targetDate: "2027-06-30", today });
    expect(fast).toMatchObject({ state: "on-track", perMonth: 30440 });
    expect(fast.state === "on-track" && fast.eta === "2027-03-21").toBe(true); // 90,000 left at 1,000 a day
    expect(jarPace({ entries, target: 180000, targetDate: "2027-02-01", today }).state).toBe("behind");
    expect(jarPace({ entries, target: 180000, targetDate: null, today }).state).toBe("steady");
  });
  it("ignores deposits older than 90 days, and withdrawals count against the pace", () => {
    expect(jarPace({ entries: [e(50000, "2026-06-01"), e(1000, "2026-12-01")], target: 100000, targetDate: null, today }).state).toBe("steady");
    expect(jarPace({ entries: [e(50000, "2026-06-01"), e(-1000, "2026-12-01")], target: 100000, targetDate: null, today }).state).toBe("no-data");
  });
});
