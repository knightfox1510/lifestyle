/** The reading library: progress, pace, and the year's shelf. Pure and unit-tested. */
import { dayNum } from "@/modules/goals/logic";
import type { LibraryItem, LibraryKind } from "@/lib/types";

export const KINDS: { key: LibraryKind; label: string; emoji: string; unit: "pages" | "lessons" }[] = [
  { key: "book", label: "Book", emoji: "📖", unit: "pages" },
  { key: "course", label: "Course", emoji: "🎓", unit: "lessons" },
  { key: "article", label: "Article", emoji: "📰", unit: "pages" },
];
export const KIND_BY_KEY = Object.fromEntries(KINDS.map((k) => [k.key, k])) as Record<LibraryKind, (typeof KINDS)[number]>;

const iso = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10);

/** Whole percent through the item, or null when its length isn't known. Only a finished item is 100. */
export function readPct(item: Pick<LibraryItem, "status" | "current_page" | "total_pages">): number | null {
  if (item.status === "done") return 100;
  if (!item.total_pages) return null;
  return Math.min(99, Math.floor((item.current_page / item.total_pages) * 100));
}

/** Pages per day since you started (at least one day, so day one isn't infinite). */
export function pagesPerDay(item: Pick<LibraryItem, "current_page" | "started_on">, today: string): number {
  if (!item.started_on || item.current_page <= 0) return 0;
  const days = Math.max(1, dayNum(today) - dayNum(item.started_on) + 1);
  return Math.round((item.current_page / days) * 10) / 10;
}

/** The day you would finish at your own pace, or null if there is no pace or no length. */
export function finishEta(item: Pick<LibraryItem, "current_page" | "total_pages" | "started_on">, today: string): string | null {
  const pace = pagesPerDay(item, today);
  if (!item.total_pages || pace <= 0 || item.current_page >= item.total_pages) return null;
  return iso(dayNum(today) + Math.ceil((item.total_pages - item.current_page) / pace));
}

/** The next page after logging some, never past the end and never below zero. */
export function nextPage(item: Pick<LibraryItem, "current_page" | "total_pages">, delta: number): number {
  const next = Math.max(0, item.current_page + delta);
  return item.total_pages ? Math.min(item.total_pages, next) : next;
}

export function finishedIn(items: LibraryItem[], year: number): LibraryItem[] {
  return items
    .filter((i) => i.status === "done" && i.finished_on?.startsWith(`${year}-`))
    .sort((a, b) => (a.finished_on ?? "").localeCompare(b.finished_on ?? ""));
}

/** A stable spine colour per title, so a book keeps its look on the shelf. */
export function spineColor(title: string): string {
  const h = [...title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 17);
  return `hsl(${h} 42% 46%)`;
}

export function averageRating(items: Pick<LibraryItem, "rating">[]): number | null {
  const r = items.map((i) => i.rating).filter((n): n is number => n !== null);
  return r.length ? Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 10) / 10 : null;
}
