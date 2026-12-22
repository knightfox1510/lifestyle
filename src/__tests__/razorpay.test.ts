import { describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

vi.mock("server-only", () => ({}));

describe("Razorpay signatures", () => {
  it("accepts the right checkout signature and rejects anything else", async () => {
    const { validPaymentSignature } = await import("@/lib/razorpay");
    const sig = createHmac("sha256", "s3cret").update("pay_1|sub_1").digest("hex");
    expect(validPaymentSignature("pay_1", "sub_1", sig, "s3cret")).toBe(true);
    expect(validPaymentSignature("pay_2", "sub_1", sig, "s3cret")).toBe(false);
    expect(validPaymentSignature("pay_1", "sub_1", sig, "")).toBe(false);
    expect(validPaymentSignature("pay_1", "sub_1", "short", "s3cret")).toBe(false);
  });
  it("checks webhook bodies byte for byte", async () => {
    const { validWebhookSignature } = await import("@/lib/razorpay");
    const body = '{"event":"subscription.charged"}';
    const sig = createHmac("sha256", "wh").update(body).digest("hex");
    expect(validWebhookSignature(body, sig, "wh")).toBe(true);
    expect(validWebhookSignature(body + " ", sig, "wh")).toBe(false);
  });
  it("knows when Plus is on", async () => {
    const { isPlus } = await import("@/lib/plus");
    expect(isPlus({ plus_until: "2027-01-31T00:00:00Z" }, Date.parse("2027-01-01"))).toBe(true);
    expect(isPlus({ plus_until: "2026-12-01T00:00:00Z" }, Date.parse("2027-01-01"))).toBe(false);
    expect(isPlus({ plus_until: null })).toBe(false);
  });
});
