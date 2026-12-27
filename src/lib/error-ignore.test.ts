import { describe, expect, it } from "vitest";
import { ignorable, isNetworkError } from "@/lib/error-ignore";

describe("what the error log skips", () => {
  it("skips dropped connections in every browser's words", () => {
    for (const m of ["Failed to fetch", "Load failed", "network error", "NetworkError when attempting to fetch resource.", "The Internet connection appears to be offline."]) {
      expect(ignorable(m)).toBe(true);
      expect(isNetworkError(new TypeError(m))).toBe(true);
    }
  });
  it("skips React's streaming script losing its placeholder, but not other parentNode bugs", () => {
    expect(ignorable("Cannot read properties of null (reading 'parentNode')", "TypeError: …\n    at $RS (https://x/?hearth_app=547:1:155693)")).toBe(true);
    expect(ignorable("Cannot read properties of null (reading 'parentNode')", "TypeError: …\n    at Menu (chunk.js:2:10)")).toBe(false);
  });
  it("keeps real bugs", () => {
    expect(ignorable("Cannot read properties of undefined (reading 'map')")).toBe(false);
    expect(isNetworkError(new Error("Minified React error #418"))).toBe(false);
  });
});
