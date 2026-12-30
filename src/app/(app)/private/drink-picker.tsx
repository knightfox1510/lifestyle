"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, Minus, Plus, Search } from "lucide-react";
import { Button, Input, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { addDays } from "@/lib/dates";
import { DRINKS, DRINK_BY_ID, KIND_ICON, KIND_LABEL, MIXERS, drinkTotals, kcalForAbv, searchDrinks, servingsFor, type Drink, type DrinkKind, type MixerKey } from "@/modules/alcohol/drinks";
import { addPrivateEntry, deletePrivateEntry } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

const chip = (on: boolean) => cx("shrink-0 rounded-full px-3 py-1.5 text-sm", on ? "bg-accent font-medium text-accent-fg" : "bg-surface text-fg-muted shadow-[0_0_0_1px_var(--border)] hover:text-fg");
const KINDS = Object.keys(KIND_LABEL) as DrinkKind[];
const SPIRITS: DrinkKind[] = ["whisky", "rum", "vodka", "gin", "brandy", "tequila", "indian"];
export type RecentDrink = { detail: string; ml: number };

/**
 * Pick a drink (196 types and brands, Indian and international), the measure and how many: shows grams of alcohol,
 * standard drinks and the empty calories before saving. The calories show in Food as one "Empty calories" line.
 */
export function DrinkPicker({ date, today, recent, onDone, quiet }: { date: string; today: string; recent: RecentDrink[]; onDone: (message: string) => void; quiet?: boolean }) {
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<DrinkKind | null>(null);
  const [drink, setDrink] = useState<Drink | null>(null);
  const [custom, setCustom] = useState<{ name: string; abv: string } | null>(null);
  const [ml, setMl] = useState(0);
  const [count, setCount] = useState(1);
  const [mixer, setMixer] = useState<MixerKey>("none");
  const [notes, setNotes] = useState("");

  const results = useMemo(() => (q || kind ? searchDrinks(q, kind) : DRINKS.filter((d) => !d.brand && d.kind !== "cocktail")).slice(0, q || kind ? 40 : 14), [q, kind]);
  const again = recent.map((r) => ({ ...r, d: DRINK_BY_ID.get(r.detail) })).filter((r): r is RecentDrink & { d: Drink } => Boolean(r.d)).slice(0, 4);

  const choose = (d: Drink, servingMl?: number) => {
    setDrink(d);
    setCustom(null);
    setMl(servingMl ?? servingsFor(d)[0].ml);
    setCount(1);
    setMixer("none");
  };
  const abv = drink?.abv ?? (custom ? Number(custom.abv) : 0);
  const kcal100 = drink?.kcal100 ?? kcalForAbv(abv);
  const totals = drinkTotals({ ml, abv, kcal100, mixer, count });
  const canMix = drink ? SPIRITS.includes(drink.kind) : Boolean(custom && abv >= 20);
  const servings = drink ? servingsFor(drink) : [{ key: "small", label: "Small peg (30 ml)", ml: 30 }, { key: "large", label: "Large peg (60 ml)", ml: 60 }, { key: "glass", label: "Glass (150 ml)", ml: 150 }, { key: "bottle", label: "Bottle (330 ml)", ml: 330 }];

  function save() {
    start(async () => {
      const r = await addPrivateEntry({ kind: "alcohol", detail: drink?.id ?? custom?.name.trim() ?? null, amount: null, occurred_on: date, notes, ml, count, mixer, abv: drink ? null : abv });
      if (r.error) return toast(r.error, { tone: "error" });
      const summary = `${totals.standardDrinks} standard drink${totals.standardDrinks === 1 ? "" : "s"} · ${totals.kcal} kcal in Food`;
      if (quiet) return onDone(`Drink logged · ${summary}`);
      toast(`Logged${date === today ? "" : date === addDays(today, -1) ? " for yesterday" : ` for ${date}`}`, {
        kind: "save",
        detail: `${totals.standardDrinks} standard drink${totals.standardDrinks === 1 ? "" : "s"} · ${totals.kcal} kcal in Food`,
        undo: r.id ? () => deletePrivateEntry(r.id!) : undefined,
      });
      onDone(summary);
    });
  }

  if (drink || custom) {
    const name = drink?.name ?? (custom!.name || "Your drink");
    return (
      <div className="space-y-3">
        <button type="button" onClick={() => { setDrink(null); setCustom(null); }} className="flex items-center gap-1 text-sm text-fg-muted hover:text-fg"><ChevronLeft className="size-4" aria-hidden />All drinks</button>
        <div className="flex items-center gap-3">
          <span aria-hidden className="text-3xl">{drink ? KIND_ICON[drink.kind] : "🥂"}</span>
          <div className="min-w-0">
            <p className="font-semibold leading-tight">{name}</p>
            <p className="text-xs text-fg-muted">{drink ? `${KIND_LABEL[drink.kind]} · ${drink.abv}% alcohol · ${drink.kcal100} kcal per 100 ml` : "Your own drink"}</p>
          </div>
        </div>
        {custom ? (
          <div className="grid grid-cols-3 gap-2">
            <Input className="col-span-2" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} maxLength={60} placeholder="What is it?" aria-label="Drink name" autoFocus />
            <Input type="number" min={0} max={96} step="0.1" value={custom.abv} onChange={(e) => setCustom({ ...custom, abv: e.target.value })} placeholder="% alcohol" aria-label="Alcohol %" />
          </div>
        ) : null}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-fg-muted">Measure</p>
          <div className="flex flex-wrap gap-1.5">
            {servings.map((s) => <button key={s.key} type="button" className={chip(ml === s.ml)} onClick={() => setMl(s.ml)}>{s.label}</button>)}
            <label className="flex items-center gap-1 text-sm text-fg-muted">
              <Input type="number" min={1} max={5000} value={ml || ""} onChange={(e) => setMl(Number(e.target.value) || 0)} className="!h-8 w-20" aria-label="Amount in ml" /> ml
            </label>
          </div>
        </div>
        {canMix ? (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-fg-muted">With</p>
            <div className="flex flex-wrap gap-1.5">{MIXERS.map((m) => <button key={m.key} type="button" className={chip(mixer === m.key)} onClick={() => setMixer(m.key)}>{m.label}</button>)}</div>
          </div>
        ) : null}
        <div className="flex items-center gap-2 text-sm">
          <span className="text-xs font-semibold text-fg-muted">How many</span>
          <button type="button" className="grid size-8 place-items-center rounded-lg bg-surface shadow-[0_0_0_1px_var(--border)]" aria-label="One less" onClick={() => setCount(Math.max(1, count - 1))}><Minus className="size-4" aria-hidden /></button>
          <span className="w-8 text-center text-lg font-semibold tabular-nums">{count}</span>
          <button type="button" className="grid size-8 place-items-center rounded-lg bg-surface shadow-[0_0_0_1px_var(--border)]" aria-label="One more" onClick={() => setCount(Math.min(30, count + 1))}><Plus className="size-4" aria-hidden /></button>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center" aria-live="polite">
          <div className="rounded-xl bg-surface px-2 py-2"><dt className="text-[11px] text-fg-muted">Alcohol</dt><dd className="font-semibold tabular-nums">{totals.alcoholG} g</dd></div>
          <div className="rounded-xl bg-surface px-2 py-2"><dt className="text-[11px] text-fg-muted">Standard drinks</dt><dd className="font-semibold tabular-nums">{totals.standardDrinks}</dd></div>
          <div className="rounded-xl bg-surface px-2 py-2"><dt className="text-[11px] text-fg-muted">Empty kcal</dt><dd className="font-semibold tabular-nums">{totals.kcal}</dd></div>
        </dl>
        <p className="text-xs text-fg-muted">The calories go into Food as one &ldquo;Empty calories&rdquo; line, with no name or nutrients. The drink itself stays here.</p>
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Note (optional)" aria-label="Note" />
        <Button className="w-full" pending={pending} disabled={!ml || (custom ? !custom.name.trim() || !(abv >= 0 && abv <= 96 && custom.abv !== "") : false)} onClick={save}>Log drink</Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {again.length ? (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-fg-muted">Again</p>
          <div className="flex flex-wrap gap-1.5">
            {again.map((r) => <button key={`${r.detail}-${r.ml}`} type="button" className={chip(false)} onClick={() => choose(r.d, r.ml)}>{KIND_ICON[r.d.kind]} {r.d.name} · {r.ml} ml</button>)}
          </div>
        </div>
      ) : null}
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" aria-hidden />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${DRINKS.length} drinks and brands`} aria-label="Search drinks" className="pl-9" />
      </label>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        <button type="button" className={chip(!kind)} onClick={() => setKind(null)}>All</button>
        {KINDS.map((k) => <button key={k} type="button" className={chip(kind === k)} onClick={() => setKind(kind === k ? null : k)}>{KIND_ICON[k]} {KIND_LABEL[k]}</button>)}
      </div>
      {!q && !kind ? <p className="text-xs text-fg-muted">Common types. Search or pick a kind for brands.</p> : null}
      <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-2xl bg-surface shadow-[0_0_0_1px_var(--border)]">
        {results.map((d) => (
          <li key={d.id}>
            <button type="button" onClick={() => choose(d)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-2">
              <span aria-hidden className="text-xl">{KIND_ICON[d.kind]}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{d.name}</span>
                <span className="block text-xs text-fg-muted">{KIND_LABEL[d.kind]} · {d.abv}%{d.serveMl ? ` · ${Math.round((d.kcal100 * d.serveMl) / 100)} kcal a glass` : ` · ${d.kcal100} kcal / 100 ml`}</span>
              </span>
            </button>
          </li>
        ))}
        {!results.length ? <li className="px-3 py-3 text-sm text-fg-muted">No match.</li> : null}
      </ul>
      <button type="button" onClick={() => { setCustom({ name: q, abv: "" }); setMl(60); setCount(1); setMixer("none"); }} className="text-sm text-fg-muted underline">Not in the list? Add your own (name and % alcohol)</button>
    </div>
  );
}
