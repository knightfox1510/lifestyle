import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

describe("pickEmail", () => {
  const now = Date.parse("2027-02-10T04:00:00Z");
  const base = { id: "u", email: "a@b.c", name: "Riya", household: "h" };
  it("welcomes new people once, an hour after they join", async () => {
    const { pickEmail } = await import("@/lib/emails");
    expect(pickEmail({ ...base, created: "2027-02-09T08:00:00Z", lastSeen: "2027-02-09" }, "2027-02-10", new Set(), now)?.kind).toBe("welcome");
    expect(pickEmail({ ...base, created: "2027-02-10T03:30:00Z", lastSeen: null }, "2027-02-10", new Set(), now)).toBeNull();
    expect(pickEmail({ ...base, created: "2027-02-09T08:00:00Z", lastSeen: "2027-02-10" }, "2027-02-10", new Set(["welcome"]), now)).toBeNull();
  });
  it("nudges after three quiet days, once per quiet spell, not after two weeks", async () => {
    const { pickEmail } = await import("@/lib/emails");
    const old = "2026-12-01T00:00:00Z";
    expect(pickEmail({ ...base, created: old, lastSeen: "2027-02-07" }, "2027-02-10", new Set(), now)).toEqual({ key: "nudge:2027-02-07", kind: "nudge" });
    expect(pickEmail({ ...base, created: old, lastSeen: "2027-02-08" }, "2027-02-10", new Set(), now)).toBeNull();
    expect(pickEmail({ ...base, created: old, lastSeen: "2027-02-07" }, "2027-02-10", new Set(["nudge:2027-02-07"]), now)).toBeNull();
    expect(pickEmail({ ...base, created: old, lastSeen: "2027-01-20" }, "2027-02-10", new Set(), now)).toBeNull();
  });
  it("sends a recap on the 1st to people who don't open the app much", async () => {
    const { pickEmail } = await import("@/lib/emails");
    const old = "2026-12-01T00:00:00Z";
    expect(pickEmail({ ...base, created: old, lastSeen: "2027-01-10" }, "2027-02-01", new Set(), now)).toEqual({ key: "recap:2027-01", kind: "recap" });
    expect(pickEmail({ ...base, created: old, lastSeen: "2027-01-30" }, "2027-02-01", new Set(), now)?.kind).not.toBe("recap");
  });
});
