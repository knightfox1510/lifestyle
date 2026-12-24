import { describe, expect, it } from "vitest";
import { LOOKS, LOOK_META, isLook, resolveLook } from "@/lib/looks";

describe("resolveLook", () => {
  it("lets this device's choice win over the account's", () => {
    expect(resolveLook("winter", "books")).toBe("winter");
  });
  it("falls back to the account's look, then Classic", () => {
    expect(resolveLook(undefined, "books")).toBe("books");
    expect(resolveLook("account", "strength")).toBe("strength");
    expect(resolveLook(null, null)).toBe("classic");
  });
  it("ignores values that aren't looks", () => {
    expect(resolveLook("hacker", "<script>")).toBe("classic");
    expect(isLook("garden")).toBe(true);
    expect(isLook("Garden")).toBe(false);
  });
  it("describes every look", () => {
    for (const l of LOOKS) expect(LOOK_META[l].name).toBeTruthy();
  });
});
