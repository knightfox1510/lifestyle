import { describe, expect, it } from "vitest";
import { errorContext } from "@/lib/report-error";

describe("what goes with a logged error", () => {
  it("says which app and web version, and whether the page was translated", () => {
    expect(errorContext({ search: "?hearth_app=547", savedApp: "500", build: "1f6e836", translated: false, cachedByWorker: true })).toBe("[android app 547 · web 1f6e836 · via service worker]");
    expect(errorContext({ search: "", savedApp: "547", build: null, translated: true, cachedByWorker: false })).toBe("[android app 547 · web local · page translated]");
    expect(errorContext({ search: "?hearth_app=<x>", savedApp: null, build: "a", translated: false, cachedByWorker: false })).toBe("[browser · web a]");
  });
});
