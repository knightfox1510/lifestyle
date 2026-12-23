import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("catalog build: Google's limits", () => {
  it("tells a per-minute limit (wait) from a daily one (stop)", async () => {
    const { quotaScope } = await import("@/lib/ai/catalog-build");
    expect(quotaScope({ status: 429, message: "Quota exceeded for metric: generate_content_free_tier_requests, limit: 10, GenerateRequestsPerMinutePerProjectPerModel-FreeTier" })).toBe("minute");
    expect(quotaScope({ status: 429, message: "RESOURCE_EXHAUSTED: GenerateRequestsPerDayPerProjectPerModel-FreeTier" })).toBe("day");
    expect(quotaScope(new Error("Bad request: invalid JSON"))).toBeNull();
  });
});
