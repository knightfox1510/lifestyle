import { describe, expect, it } from "vitest";
import type { LabResult } from "@/lib/types";
import { bloodReport, rangePosition, systemOf } from "./report";

const r = (marker: string, value: number, flag: LabResult["flag"], test_date = "2026-12-11", ref_low: number | null = null, ref_high: number | null = null): LabResult =>
  ({ id: marker + test_date, owner_id: "u", created_by: "u", household_id: "h", document_id: null, test_date, panel: null, marker, value, value_text: null, unit: "x", ref_low, ref_high, ref_text: null, flag, source: "manual", include_in_ai: true, created_at: "" }) as LabResult;

describe("systemOf", () => {
  it("puts markers where they belong", () => {
    expect(systemOf("LDL cholesterol")).toBe("heart");
    expect(systemOf("HbA1c")).toBe("sugar");
    expect(systemOf("Hemoglobin")).toBe("blood");
    expect(systemOf("Haemoglobin")).toBe("blood");
    expect(systemOf("Free T4")).toBe("thyroid");
    expect(systemOf("ALT (SGPT)")).toBe("liver");
    expect(systemOf("eGFR")).toBe("kidneys");
    expect(systemOf("Vitamin D (25-OH)")).toBe("bones");
    expect(systemOf("CRP")).toBe("inflammation");
    expect(systemOf("Something new")).toBeNull();
  });
});

describe("rangePosition", () => {
  it("puts the range in the middle half of the bar", () => {
    expect(rangePosition(12, 12, 16)).toBeCloseTo(0.25);
    expect(rangePosition(16, 12, 16)).toBeCloseTo(0.75);
    expect(rangePosition(14, 12, 16)).toBeCloseTo(0.5);
  });
  it("handles one-sided ranges and keeps the dot on the bar", () => {
    expect(rangePosition(100, null, 100)).toBeCloseTo(2 / 3);
    expect(rangePosition(500, null, 100)).toBe(0.98);
    expect(rangePosition(-5, 12, 16)).toBe(0.02);
    expect(rangePosition(5, null, null)).toBeNull();
  });
});

describe("bloodReport", () => {
  it("counts, groups and puts the worst first", () => {
    const rep = bloodReport([
      r("LDL cholesterol", 148, "high", "2026-12-11", null, 100),
      r("LDL cholesterol", 156, "high", "2026-06-12", null, 100),
      r("HDL cholesterol", 52, "normal", "2026-12-11", 50, null),
      r("Vitamin D (25-OH)", 18, "low", "2026-12-11", 30, 100),
      r("Hemoglobin", 13.8, "normal", "2026-12-11", 12, 15.5),
    ]);
    expect(rep.tested).toBe(4);
    expect(rep.inRange).toBe(2);
    expect(rep.toWatch).toBe(2);
    expect(rep.percent).toBe(50);
    expect(rep.latestDate).toBe("2026-12-11");
    const heart = rep.systems.find((s) => s.key === "heart")!;
    expect(heart.tone).toBe("high");
    expect(heart.headline.latest.marker).toBe("LDL cholesterol");
    expect(heart.headline.history.map((h) => h.value)).toEqual([156, 148]);
    expect(rep.systems.find((s) => s.key === "bones")!.tone).toBe("low");
    expect(rep.systems.find((s) => s.key === "blood")!.tone).toBe("good");
  });
});
