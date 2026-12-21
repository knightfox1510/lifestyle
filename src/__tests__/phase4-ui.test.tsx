import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/app/(app)/jars/actions", () => ({ addEntry: vi.fn(), addJar: vi.fn() }));
vi.mock("@/app/(app)/library/actions", () => ({ addItem: vi.fn(), deleteItem: vi.fn(), finishItem: vi.fn(), logPages: vi.fn(), rateItem: vi.fn(), reopenItem: vi.fn(), startItem: vi.fn() }));
vi.mock("@/app/(app)/chores/actions", () => ({ addChore: vi.fn(), archiveChore: vi.fn(), completeChore: vi.fn(), deleteChore: vi.fn(), undoChore: vi.fn(), updateChore: vi.fn() }));
vi.mock("@/components/toaster", () => ({ useToast: () => ({ toast: vi.fn() }), haptic: vi.fn() }));
vi.mock("@/lib/i18n/client", async () => {
  const { makeT } = await import("@/lib/i18n/core");
  return { useT: () => makeT("en") };
});

import { JarSvg } from "@/components/jars/jar";
import { QuickAdd } from "@/components/jars/jar-actions";
import { Shelf } from "@/components/library/shelf";
import { DoneRow, ReadingCard, Stars, WantRow } from "@/components/library/library-ui";
import { ChoreItem } from "@/components/chores/chores-ui";
import type { LibraryItem } from "@/lib/types";

describe("jars", () => {
  it("fills to the right level and gives each jar its own clip path", () => {
    const a = renderToStaticMarkup(<JarSvg uid="j1" pct={62} label="62% full" />);
    const b = renderToStaticMarkup(<JarSvg uid="j2" pct={62} label="62% full" />);
    expect(a).toContain('aria-label="62% full"');
    expect(a).toContain("translateY(43px)"); // 142 - round(62 * 1.12) = 73, less the 30 the rect starts at
    expect(a).toContain('id="jar-j1"');
    expect(b).toContain('id="jar-j2"');
    expect(renderToStaticMarkup(<JarSvg uid="j" pct={0} label="x" />)).toContain("translateY(112px)");
    expect(renderToStaticMarkup(<JarSvg uid="j" pct={100} label="x" />)).toContain("translateY(0px)");
  });
  it("offers the three one-tap amounts, formatted for India", () => {
    const html = renderToStaticMarkup(<QuickAdd jarId="j" currency="INR" locale="en-IN" funded={false} />);
    for (const n of ["+1,000", "+5,000", "+10,000"]) expect(html).toContain(n);
    expect(html).not.toContain('disabled=""');
  });
  it("won't take more money once the jar is funded", () => {
    expect(renderToStaticMarkup(<QuickAdd jarId="j" currency="INR" locale="en-IN" funded />).match(/disabled=""/g)?.length).toBe(3);
  });
});

describe("library", () => {
  const book = (o: Partial<LibraryItem>): LibraryItem => ({
    id: "b", owner_id: "u", household_id: "h", kind: "book", title: "Deep Work", author: null, status: "done", total_pages: 300, current_page: 300,
    rating: null, notes: null, goal_id: null, started_on: null, finished_on: "2027-02-01", created_at: "2027-01-01T00:00:00Z", ...o,
  });
  it("lines finished books up as spines, taller for longer ones, each titled", () => {
    const html = renderToStaticMarkup(<Shelf label="2 finished" items={[book({ id: "a", title: "Short", total_pages: 100 }), book({ id: "b", title: "Long one", total_pages: 600 })]} />);
    expect(html).toContain('aria-label="2 finished"');
    expect(html).toContain('title="Short"');
    expect(html).toContain("height:63px"); // 56 + round(100/600*40)=7
    expect(html).toContain("height:96px"); // 56 + 40
  });
  it("shows progress, pace and finish date for what you're reading", () => {
    const html = renderToStaticMarkup(
      <ReadingCard canWrite etaText="5 Jan" row={{ id: "b", title: "Deep Work", author: "Cal Newport", emoji: "📖", unit: "pages", page: 120, total: 300, pct: 40, pace: 12, eta: "2027-01-05", goalTitle: "Read 12 books" }} />,
    );
    expect(html).toContain("Deep Work");
    expect(html).toContain("40%");
    expect(html).toContain("120 of 300 pages");
    expect(html).toContain("12 a day");
    expect(html).toContain("done around 5 Jan");
    expect(html).toContain("Cal Newport · Read 12 books");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain("+10");
    expect(html).toContain("+25");
  });
  it("has no logging controls for someone who can only look", () => {
    const html = renderToStaticMarkup(<ReadingCard canWrite={false} etaText={null} row={{ id: "b", title: "T", author: null, emoji: "📖", unit: "pages", page: 1, total: null, pct: null, pace: 0, eta: null, goalTitle: null }} />);
    expect(html).not.toContain("+10");
    expect(html).not.toContain("Mark as finished");
    expect(html).toContain("1 pages in");
  });
  it("rates with five stars, one selected", () => {
    const html = renderToStaticMarkup(<Stars value={4} onChange={() => {}} />);
    expect(html.match(/role="radio"/g)?.length).toBe(5);
    expect(html.match(/aria-checked="true"/g)?.length).toBe(1);
    expect(html).toContain("4 stars");
  });
  it("queues and finishes", () => {
    expect(renderToStaticMarkup(<WantRow id="w" title="Atomic Habits" author="James Clear" emoji="📖" total={320} unit="pages" canWrite canDelete />)).toContain("James Clear · 320 pages");
    expect(renderToStaticMarkup(<DoneRow id="d" title="Deep Work" author={null} emoji="📖" rating={5} finished="1 Feb 2027" canWrite />)).toContain("1 Feb 2027");
  });
});

describe("chores", () => {
  const row = { id: "c", name: "Take out the bins", emoji: "🗑️", points: 2, every: 3, everyLabel: "every 3 days", due: "2 days overdue", overdue: true, turn: "Priya", mine: false };
  it("says what is due, how big, and whose turn", () => {
    const html = renderToStaticMarkup(<ChoreItem row={row} />);
    expect(html).toContain("Take out the bins");
    expect(html).toContain("2 days overdue");
    expect(html).toContain("2 points");
    expect(html).toContain("Priya&#x27;s turn");
    expect(html).toContain("text-danger");
    expect(html).toContain("Mark Take out the bins done");
  });
  it("marks your own turn", () => {
    const html = renderToStaticMarkup(<ChoreItem row={{ ...row, mine: true, turn: "You", points: 1, overdue: false, due: "Due today" }} />);
    expect(html).toContain("Your turn");
    expect(html).toContain("1 point");
    expect(html).not.toContain("1 points");
  });
});
