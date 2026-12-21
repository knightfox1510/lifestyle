import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ModuleIcon } from "@/components/icons";
import { cx } from "@/components/ui";

export type HubItem = { href: string; iconKey: string; name: string; status?: string | null; alert?: boolean; /** A number worth a bubble on the icon (doses left, items expiring). */ count?: number };

/** Each feature's colour block (the mockup's palette): a fill and the ink that reads on it. */
const BLOCK: Record<string, "blue" | "orange" | "green" | "yellow" | "lilac"> = {
  goals: "green",
  medicines: "green", supplements: "green", checkin: "yellow", habits: "yellow",
  bladder_diary: "blue", pelvic_floor: "lilac", cycle: "orange", private_log: "lilac",
  body_recomp: "green", fitness: "orange", wearables: "blue", medical_records: "lilac",
  food_diary: "orange", groceries: "yellow", pantry: "green", recipes: "orange", dining: "lilac",
  child: "yellow", maintenance: "blue", documents: "lilac", subscriptions: "green", occasions: "orange", travel: "blue", watchlist: "lilac",
  jars: "yellow", library: "lilac", chores: "blue", journal: "lilac",
};
const TONE_CLASS = {
  blue: "bg-blue text-blue-ink",
  orange: "bg-orange text-orange-ink",
  green: "bg-green text-green-ink",
  yellow: "bg-yellow text-yellow-ink",
  lilac: "bg-lilac text-lilac-ink",
} as const;
const ORDER = ["blue", "orange", "green", "yellow", "lilac"] as const;

/** Each tile's colour: the feature's own, unless the tile beside or above already has it (2 columns). */
export function tonesFor(keys: string[]): (typeof ORDER)[number][] {
  const out: (typeof ORDER)[number][] = [];
  keys.forEach((key, k) => {
    const taken = new Set([k % 2 ? out[k - 1] : undefined, out[k - 2]]);
    const want = BLOCK[key] ?? ORDER[k % ORDER.length];
    out.push(taken.has(want) ? ORDER.find((o) => !taken.has(o) && o !== want) ?? want : want);
  });
  return out;
}

/** Big tappable colour blocks with a live one-line status (used by the Health, Food, Home and Me hubs). */
export function HubGrid({ title, items }: { title?: string; items: HubItem[] }) {
  if (!items.length) return null;
  return (
    <section className="space-y-2.5">
      {title ? <h2 className="px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-fg-muted">{title}</h2> : null}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {tonesFor(items.map((i) => i.iconKey)).map((tone, k) => {
          const i = items[k];
          return (
            <Link
              key={i.href}
              href={i.href}
              className={cx("pressable card-lift group relative flex min-h-[118px] flex-col justify-between overflow-hidden rounded-[22px] p-4 [animation:rise-in_.45s_cubic-bezier(.2,.8,.2,1)_both]", TONE_CLASS[tone])}
              style={{ animationDelay: `${Math.min(k, 8) * 45}ms` }}
            >
              <span aria-hidden className="pointer-events-none absolute -right-6 -top-8 size-24 rounded-full bg-white/15 transition-transform duration-300 group-hover:scale-125" />
              <div className="relative flex items-start justify-between">
                <span className="relative grid size-10 place-items-center rounded-2xl bg-white/25 transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110">
                  <ModuleIcon moduleKey={i.iconKey} />
                  {i.count ? (
                    <span className={cx("absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-semibold tabular-nums ring-2 ring-white/70 [animation:pop_.4s_ease-out]", i.alert ? "bg-danger text-white" : "bg-ink text-cream")}>
                      {i.count > 99 ? "99+" : i.count}
                    </span>
                  ) : null}
                </span>
                <ChevronRight className="size-4 opacity-0 transition group-hover:opacity-80" aria-hidden />
              </div>
              <div className="relative">
                <p className="font-display text-[19px] leading-[1.05] tracking-[-0.02em]">{i.name}</p>
                {i.status ? <p className={cx("mt-1 line-clamp-2 text-[12.5px] leading-snug opacity-90", i.alert && "font-semibold")}>{i.alert ? <span aria-hidden className="mr-1.5 inline-block size-1.5 rounded-full bg-current align-middle [animation:glow_1.8s_ease-in-out_infinite]" /> : null}{i.status}</p> : null}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** Plain list rows for settings-style links. */
export function HubList({ title, items }: { title?: string; items: { href: string; name: string; hint?: string; /** A small tinted icon badge, e.g. <Bell />. */ icon?: React.ReactNode; tint?: string }[] }) {
  return (
    <section className="space-y-2.5">
      {title ? <h2 className="px-1 text-[13px] font-medium uppercase tracking-[0.08em] text-fg-muted">{title}</h2> : null}
      <div className="divide-y divide-border overflow-hidden rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--border)]">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="pressable flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-surface-2/50">
            {i.icon ? (
              <span className="grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[18px]" style={{ background: `color-mix(in oklab, ${i.tint ?? "var(--accent)"} 16%, var(--surface))`, color: `color-mix(in oklab, ${i.tint ?? "var(--accent)"} 78%, var(--fg))` }} aria-hidden>
                {i.icon}
              </span>
            ) : null}
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{i.name}</span>
              {i.hint ? <span className="block truncate text-[13px] text-fg-muted">{i.hint}</span> : null}
            </span>
            <ChevronRight className="size-4 shrink-0 text-fg-muted" aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}
