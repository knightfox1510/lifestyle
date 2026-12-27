import { describe, expect, it } from "vitest";
import { readinessReasons, reasonShort } from "./recomp";

describe("readinessReasons", () => {
  it("puts the part that pulled readiness down first", () => {
    const r = readinessReasons({ sleep: 402, hrv: 47, hrvBase: 46, rhr: 72, rhrBase: 66 });
    expect(r.map((x) => x.kind)).toEqual(["rhr", "sleep", "hrv"]);
    expect(r[0]).toMatchObject({ diff: 6, effect: "bad" });
    expect(r[1]).toMatchObject({ diff: -18, effect: "neutral" });
    expect(r[2].effect).toBe("neutral");
  });
  it("has a short line for phone widgets", () => {
    const rs = readinessReasons({ sleep: 352, hrv: 44, hrvBase: 58, rhr: 63, rhrBase: 58 });
    const by = (k: string) => reasonShort(rs.find((r) => r.kind === k)!);
    expect([by("hrv"), by("rhr"), by("sleep")]).toEqual(["HRV 24% below usual", "Resting HR 5 above usual", "Sleep 68 min short of 7 h"]);
  });
  it("skips parts with no data or no usual to compare with", () => {
    const r = readinessReasons({ sleep: 480, hrv: 50, hrvBase: null, rhr: null, rhrBase: 60 });
    expect(r).toEqual([{ kind: "sleep", value: 480, diff: 60, effect: "good" }]);
  });
});
