import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { aiCanCountDrinks, emptyKcalByDay } from "@/lib/empty-kcal";
import type { AppSession } from "@/lib/session";

const session = (aiOn: boolean) => {
  const rpc = vi.fn(async () => ({ data: [{ day: "2026-12-24", kcal: 410 }], error: null }));
  return { s: { userId: "me", profile: { ai_include_alcohol: aiOn }, isModuleEnabled: () => true, supabase: { rpc } } as unknown as AppSession, rpc };
};

describe("empty calories", () => {
  it("are a number per day for anything on screen", async () => {
    const { s } = session(false);
    expect((await emptyKcalByDay(s, "me", "2026-12-24", "2026-12-24")).get("2026-12-24")).toBe(410);
  });
  it("never reach AI unless the owner lets the coach count drinks", async () => {
    const off = session(false);
    expect((await emptyKcalByDay(off.s, "me", "2026-12-24", "2026-12-24", { forAi: true })).size).toBe(0);
    expect(off.rpc).not.toHaveBeenCalled();
    const on = session(true);
    expect((await emptyKcalByDay(on.s, "me", "2026-12-24", "2026-12-24", { forAi: true })).get("2026-12-24")).toBe(410);
    // A partner's drinks never go to AI, even with your own switch on.
    expect(aiCanCountDrinks(on.s, "partner")).toBe(false);
    expect((await emptyKcalByDay(on.s, "partner", "2026-12-24", "2026-12-24", { forAi: true })).size).toBe(0);
  });
});
