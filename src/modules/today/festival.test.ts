import { describe, expect, it } from "vitest";
import { festivalOn } from "./festival";

describe("festivalOn", () => {
  it("shows Christmas from 20 December to New Year's Day", () => {
    expect(festivalOn("2026-12-19")).toBeNull();
    expect(festivalOn("2026-12-20")).toBe("christmas");
    expect(festivalOn("2026-12-25")).toBe("christmas");
    expect(festivalOn("2026-12-31")).toBe("christmas");
    expect(festivalOn("2027-01-01")).toBe("christmas");
    expect(festivalOn("2027-01-02")).toBeNull();
  });
  it("shows Diwali from Dhanteras to Bhai Dooj", () => {
    expect(festivalOn("2026-11-05")).toBeNull();
    expect(festivalOn("2026-11-06")).toBe("diwali");
    expect(festivalOn("2026-11-08")).toBe("diwali");
    expect(festivalOn("2026-11-10")).toBe("diwali");
    expect(festivalOn("2026-11-11")).toBeNull();
    expect(festivalOn("2027-10-29")).toBe("diwali");
  });
  it("is quiet on other days and for years without a Diwali date", () => {
    expect(festivalOn("2026-06-15")).toBeNull();
    expect(festivalOn("2040-11-01")).toBeNull();
    expect(festivalOn("bad")).toBeNull();
  });
});
