import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { supplementRows } from "@/lib/supplement-nutrients";
import { localDate } from "@/lib/dates";

describe("supplements beside the food", () => {
  const tz = "Asia/Kolkata";
  const food = [{ eaten_at: "2026-03-10T04:00:00.000Z" }];
  const taken = { "2026-03-09": { protein_g: 24 }, "2026-03-10": { protein_g: 24, calories: 120 }, "2026-03-11": { protein_g: 5 } };

  it("adds to days with food, on the same day", () => {
    const rows = supplementRows(taken, tz, food);
    expect(rows.map((r) => [localDate(r.eaten_at, tz), r.protein_g, r.calories])).toEqual([["2026-03-10", 24, 120]]);
  });

  it("counts today even before the first meal", () => {
    expect(supplementRows(taken, tz, food, "2026-03-11").map((r) => r.protein_g)).toEqual([24, 5]);
  });
});
