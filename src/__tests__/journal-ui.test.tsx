import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/app/(app)/journal/actions", () => ({ saveEntry: vi.fn() }));
vi.mock("@/components/toaster", () => ({ useToast: () => ({ toast: vi.fn() }), haptic: vi.fn() }));
vi.mock("@/lib/i18n/client", async () => {
  const { makeT } = await import("@/lib/i18n/core");
  return { useT: () => makeT("en") };
});

import { YearPixels } from "@/components/journal/year-pixels";
import { EntryForm } from "@/components/journal/entry-form";
import { makeT } from "@/lib/i18n/core";
import { yearPixels } from "@/modules/goals/review";

describe("year in pixels", () => {
  const grid = yearPixels(2027, [
    { date: "2027-01-01", mood: 5, hasText: true },
    { date: "2027-01-02", mood: 1, hasText: false },
    { date: "2027-01-03", mood: null, hasText: true },
  ], "2027-01-10");
  const html = renderToStaticMarkup(<YearPixels grid={grid} year={2027} selected="2027-01-02" t={makeT("en")} locale="en-IN" />);

  it("links every day up to today, and only those", () => {
    expect((html.match(/href="\/journal\?year=2027&amp;date=/g) ?? []).length).toBe(10);
    expect(html).not.toContain("date=2027-01-11");
    expect(html).toContain("date=2027-01-10");
  });
  it("says each day's mood in words, for screen readers", () => {
    expect(html).toContain('aria-label="1 Jan: Great, wrote something"');
    expect(html).toContain('aria-label="2 Jan: Rough"');
    expect(html).toContain('aria-label="4 Jan: No mood"');
  });
  it("rings days with writing, marks the chosen day, and has a key", () => {
    expect((html.match(/ring-inset/g) ?? []).length).toBe(2 + 1); // two written days plus the key's sample
    expect(html).toContain("outline-accent");
    expect(html).toContain("Wrote something");
    for (const m of ["Rough", "Low", "Okay", "Good", "Great"]) expect(html).toContain(m);
  });
  it("gets February right", () => {
    expect(grid[1]).toHaveLength(28);
    expect(grid.flat()).toHaveLength(365);
  });
});

describe("entry form", () => {
  it("shows the saved mood and words, and offers no save when nothing changed", () => {
    const html = renderToStaticMarkup(<EntryForm date="2027-01-02" initialBody="A slow, good day." initialMood={4} canWrite dayIndex={3} />);
    expect(html).toContain("A slow, good day.");
    expect(html).toMatch(/aria-checked="true"[^>]*>(?:(?!<button)[\s\S])*Good/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>(?:(?!<\/button>)[\s\S])*Save entry/);
  });
  it("is read-only for a partner", () => {
    const html = renderToStaticMarkup(<EntryForm date="2027-01-02" initialBody="Private" initialMood={null} canWrite={false} dayIndex={0} />);
    expect(html).toContain("readOnly");
    expect(html).not.toContain("Save entry");
  });
});
