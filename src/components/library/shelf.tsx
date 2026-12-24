import { spineColor } from "@/modules/library/logic";
import type { LibraryItem } from "@/lib/types";

/** The year's finished items as book spines on a shelf: taller for longer books, each its own colour. */
export function Shelf({ items, label }: { items: LibraryItem[]; label: string }) {
  return (
    <div role="img" aria-label={label}>
      <div className="flex items-end gap-1 overflow-x-auto px-1 pt-2">
        {items.map((b) => {
          const h = 56 + Math.min(40, Math.round(((b.total_pages ?? 200) / 600) * 40));
          return (
            <span key={b.id} className="grid w-7 shrink-0 place-items-center overflow-hidden rounded-t-[4px] px-0.5 text-[11px] font-medium leading-tight text-white" style={{ height: h, background: spineColor(b.title) }} title={b.title}>
              <span style={{ writingMode: "vertical-rl", maxHeight: h - 8 }} className="truncate">{b.title}</span>
            </span>
          );
        })}
      </div>
      <div className="h-2 rounded-sm bg-fg/20" aria-hidden />
    </div>
  );
}
