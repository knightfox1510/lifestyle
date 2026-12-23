import { vi } from "vitest";
vi.mock("server-only", () => ({}));
import { describe, expect, it } from "vitest";
import { isThinkingRefusal, thinkingConfig, withThinkingFallback } from "@/lib/ai/gemini";

const refusal = Object.assign(new Error('{"error":{"code":400,"message":"Thinking level MINIMAL is not supported for this model. Please retry with other thinking level.","status":"INVALID_ARGUMENT"}}'), { status: 400 });

describe("thinking fallback", () => {
  it("recognises Google's refusal and nothing else", () => {
    expect(isThinkingRefusal(refusal)).toBe(true);
    expect(isThinkingRefusal(new Error("429 RESOURCE_EXHAUSTED"))).toBe(false);
    expect(isThinkingRefusal(new Error("400 bad schema"))).toBe(false);
  });

  it("retries once at the next level, and remembers the model", async () => {
    const model = "gemini-flash-lite-latest-test";
    const seen: unknown[] = [];
    const out = await withThinkingFallback(model, "minimal", async (cfg) => {
      seen.push(cfg);
      if (seen.length === 1) throw refusal;
      return "ok";
    });
    expect(out).toBe("ok");
    expect(seen).toEqual([{ thinkingConfig: { thinkingLevel: "MINIMAL" } }, { thinkingConfig: { thinkingLevel: "LOW" } }]);
    // Next time it goes straight to LOW.
    expect(thinkingConfig(model, "minimal")).toEqual({ thinkingConfig: { thinkingLevel: "LOW" } });
  });

  it("passes other errors through without retrying", async () => {
    let calls = 0;
    await expect(withThinkingFallback("gemini-flash-latest-x", "minimal", async () => { calls++; throw new Error("boom"); })).rejects.toThrow("boom");
    expect(calls).toBe(1);
  });
});
