import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";

describe("toCsv", () => {
  it("quotes, merges columns and defuses formulas", () => {
    const out = toCsv([{ a: 1, b: 'say "hi", ok' }, { a: -2.5, c: { x: 1 } }, { b: "=SUM(A1)" }]);
    const lines = out.replace("\uFEFF", "").trim().split("\r\n");
    expect(lines[0]).toBe("a,b,c");
    expect(lines[1]).toBe('1,"say ""hi"", ok",');
    expect(lines[2]).toBe('-2.5,,"{""x"":1}"');
    expect(lines[3]).toBe(",'=SUM(A1),");
  });
});
