import { describe, expect, it } from "vitest";
import { averageRating, finishEta, finishedIn, nextPage, pagesPerDay, readPct, spineColor } from "@/modules/library/logic";
import type { LibraryItem } from "@/lib/types";

const item = (o: Partial<LibraryItem> = {}): LibraryItem => ({
  id: "i", owner_id: "u", household_id: "h", kind: "book", title: "Deep Work", author: null, status: "reading", total_pages: 300, current_page: 120,
  rating: null, notes: null, goal_id: null, started_on: "2026-12-12", finished_on: null, created_at: "2026-12-12T00:00:00Z", ...o,
});

describe("reading progress", () => {
  it("is a whole percent, and 100 only when finished", () => {
    expect(readPct(item())).toBe(40);
    expect(readPct(item({ current_page: 300 }))).toBe(99);
    expect(readPct(item({ status: "done", current_page: 300 }))).toBe(100);
    expect(readPct(item({ total_pages: null }))).toBeNull();
    expect(readPct(item({ status: "done", total_pages: null }))).toBe(100);
  });
  it("works out pace from the day you started, counting the first day", () => {
    expect(pagesPerDay(item(), "2026-12-21")).toBe(12); // 120 pages over 10 days
    expect(pagesPerDay(item({ started_on: "2026-12-21", current_page: 30 }), "2026-12-21")).toBe(30);
    expect(pagesPerDay(item({ started_on: null }), "2026-12-21")).toBe(0);
    expect(pagesPerDay(item({ current_page: 0 }), "2026-12-21")).toBe(0);
  });
  it("estimates the finish day, or says nothing when it can't", () => {
    expect(finishEta(item(), "2026-12-21")).toBe("2027-01-05"); // 180 left at 12 a day = 15 days
    expect(finishEta(item({ total_pages: null }), "2026-12-21")).toBeNull();
    expect(finishEta(item({ current_page: 300 }), "2026-12-21")).toBeNull();
    expect(finishEta(item({ started_on: null }), "2026-12-21")).toBeNull();
  });
  it("keeps the page inside the book", () => {
    expect(nextPage(item(), 25)).toBe(145);
    expect(nextPage(item(), 500)).toBe(300);
    expect(nextPage(item(), -500)).toBe(0);
    expect(nextPage(item({ total_pages: null }), 40)).toBe(160);
  });
});

describe("the year's shelf", () => {
  it("lists what finished in that year, in the order you finished it", () => {
    const items = [
      item({ id: "a", status: "done", finished_on: "2027-03-01" }),
      item({ id: "b", status: "done", finished_on: "2027-01-10" }),
      item({ id: "c", status: "done", finished_on: "2026-12-30" }),
      item({ id: "d", status: "reading" }),
    ];
    expect(finishedIn(items, 2027).map((i) => i.id)).toEqual(["b", "a"]);
    expect(finishedIn(items, 2026).map((i) => i.id)).toEqual(["c"]);
  });
  it("gives a book the same spine every time, and averages ratings that exist", () => {
    expect(spineColor("Deep Work")).toBe(spineColor("Deep Work"));
    expect(spineColor("Deep Work")).not.toBe(spineColor("Atomic Habits"));
    expect(averageRating([{ rating: 5 }, { rating: 4 }, { rating: null }])).toBe(4.5);
    expect(averageRating([{ rating: null }])).toBeNull();
  });
});
