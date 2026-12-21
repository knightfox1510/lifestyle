import { describe, expect, it } from "vitest";
import { tonesFor } from "@/components/hub";

describe("tonesFor", () => {
  it("keeps a feature's own colour when nothing next to it clashes", () => {
    expect(tonesFor(["medicines", "checkin"])).toEqual(["green", "yellow"]);
  });
  it("never repeats a colour beside or above in a 2-column grid", () => {
    const t = tonesFor(["medicines", "supplements", "checkin", "habits", "body_recomp", "fitness"]);
    for (let k = 0; k < t.length; k++) {
      if (k % 2) expect(t[k]).not.toBe(t[k - 1]);
      if (k >= 2) expect(t[k]).not.toBe(t[k - 2]);
    }
  });
});
