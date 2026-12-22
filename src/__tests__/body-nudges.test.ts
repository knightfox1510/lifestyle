import { describe, expect, it } from "vitest";
import { photoNudge, proteinNudge, weighInNudge } from "@/modules/body/nudges";

const t = (k: string, v?: Record<string, string | number>) => k.replace(/\{(\w+)\}/g, (_, x) => String(v?.[x] ?? ""));
describe("body nudges", () => {
  it("weigh-in only on Mondays and Thursdays, after 3+ days, once you've started", () => {
    expect(weighInNudge({ today: "2026-12-21", weekday: 1, lastWeighIn: "2026-12-17" }, t)?.url).toBe("/body");
    expect(weighInNudge({ today: "2026-12-21", weekday: 1, lastWeighIn: "2026-12-20" }, t)).toBeNull();
    expect(weighInNudge({ today: "2026-12-22", weekday: 2, lastWeighIn: "2026-12-10" }, t)).toBeNull();
    expect(weighInNudge({ today: "2026-12-21", weekday: 1, lastWeighIn: null }, t)).toBeNull();
  });
  it("photo on the 1st and 3rd until one is taken", () => {
    expect(photoNudge({ today: "2027-01-01", photosThisMonth: 0, everTaken: true }, t)?.url).toBe("/body/photos");
    expect(photoNudge({ today: "2027-01-03", photosThisMonth: 0, everTaken: false }, t)?.body).toContain("before photo");
    expect(photoNudge({ today: "2027-01-03", photosThisMonth: 1, everTaken: true }, t)).toBeNull();
    expect(photoNudge({ today: "2027-01-02", photosThisMonth: 0, everTaken: true }, t)).toBeNull();
  });
  it("protein when meals are logged but under 70%", () => {
    expect(proteinNudge({ protein: 60, goal: 128, mealsLogged: 2 }, t)?.title).toContain("68 g");
    expect(proteinNudge({ protein: 100, goal: 128, mealsLogged: 2 }, t)).toBeNull();
    expect(proteinNudge({ protein: 0, goal: 128, mealsLogged: 0 }, t)).toBeNull();
  });
});
