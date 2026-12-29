"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Plus, Search, X } from "lucide-react";
import { Button, Card, Input, cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { foodEmoji } from "@/modules/food/emoji";
import { useToast } from "@/components/toaster";
import { VoiceButton } from "@/components/voice-input";
import type { FoodHit, PersonPortion } from "@/components/nutrition-ui";
import type { Meal } from "@/lib/types";
import { MEAL_META, eatenAtFor, mealForHour, type LogDay } from "@/modules/food/meta";
import type { Nutrients } from "@/modules/nutrition/nutrients";
import { FoodAmountLogger } from "./food-logger";
import { repeatFood, undoFoodEntries } from "./actions";

export type RecentFood = { id: string; description: string; quantity: string | null; calories: number | null; meal: Meal; grams?: number | null; /** How many times it has been had at this meal. */ times?: number };

/**
 * One search for everything you can log: what you've had recently (one tap
 * logs it again), your foods, recipes, Indian dishes, built-in staples and
 * USDA. Pick one → choose the amount → log. Nothing has to be saved first.
 */
export function FoodQuickSearch({ ownerId, people, day, meal, recent, compact }: { ownerId: string; people: PersonPortion[]; day: LogDay; meal?: Meal; recent: RecentFood[]; compact?: boolean }) {
  const { toast } = useToast();
  const t = useT();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<FoodHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<FoodHit | null>(null);
  const [pending, start] = useTransition();
  const seq = useRef(0);
  const targetMeal = meal ?? mealForHour(new Date().getHours());

  useEffect(() => {
    if (q.trim().length < 2) return;
    const id = ++seq.current;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/food/search?q=${encodeURIComponent(q.trim())}`);
        const body = await res.json();
        if (id === seq.current) setHits(body.results ?? []);
      } catch {
        if (id === seq.current) setHits([]);
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  const query = q.trim().toLowerCase();
  const recentHits = query.length >= 2 ? recent.filter((r) => r.description.toLowerCase().includes(query)).slice(0, 4) : [];
  // With an empty box inside a meal card, offer what's usually had at that meal: the most often first.
  const usual = !query && meal ? recent.filter((r) => r.meal === meal).sort((a, b) => (b.times ?? 1) - (a.times ?? 1)).slice(0, 5) : [];
  const regular = usual.filter((r) => (r.times ?? 1) > 1).slice(0, 4);

  const addAll = () =>
    start(async () => {
      const ids: string[] = [];
      for (const r of regular) {
        const res = await repeatFood(r.id, ownerId, targetMeal, eatenAtFor(day, targetMeal));
        if (res.error) {
          toast(res.error, { tone: "error" });
          break;
        }
        if (res.id) ids.push(res.id);
      }
      if (ids.length) toast(t("{n} added", { n: ids.length }), { kind: "food", undo: () => undoFoodEntries(ids) });
    });

  const again = (r: RecentFood) =>
    start(async () => {
      const res = await repeatFood(r.id, ownerId, targetMeal, eatenAtFor(day, targetMeal));
      if (res.error) return toast(res.error, { tone: "error" });
      toast(`${r.description} added to ${MEAL_META[targetMeal].label}${r.calories != null ? ` · ${r.calories} kcal` : ""}`, { kind: "food", undo: res.id ? () => undoFoodEntries([res.id!]) : undefined });
      setQ("");
    });

  if (picked) {
    const per100 = picked.per100 ?? picked.perServing ?? {};
    const servingG = picked.per100 ? (picked.servingG ?? null) : 100;
    return (
      <Card className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">{picked.name} <span className="text-xs font-normal text-fg-muted">· {picked.source}</span></p>
          <button type="button" onClick={() => setPicked(null)} className="rounded p-1 text-fg-muted hover:text-fg" aria-label="Back to search"><X className="size-4" aria-hidden /></button>
        </div>
        <FoodAmountLogger
          key={`${picked.name}-${meal ?? ""}`}
          name={picked.name}
          per100={per100 as Nutrients}
          servingG={servingG}
          servingLabel={picked.per100 ? (picked.servingLabel ?? null) : "1 serving"}
          irritants={picked.irritants}
          accuracy={picked.ref.kind === "custom" ? "label" : "calculated"}
          me={ownerId}
          people={people}
          meal={targetMeal}
          day={day}
          onLogged={() => { setPicked(null); setQ(""); }}
          stapleKey={picked.ref.kind === "staple" ? picked.ref.key : null}
        />
      </Card>
    );
  }

  return (
    <div className={cx("space-y-1.5", compact ? "" : "rounded-2xl")}>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={meal ? `Search to add to ${MEAL_META[meal].label.toLowerCase()}…` : "Search foods you've had, your foods, dishes…"} className="!pl-9" aria-label="Search foods to log" />
        </div>
        <VoiceButton onText={(text) => setQ(text.trim())} />
      </div>
      {usual.length ? (
        <div className="space-y-1">
          <p className="px-1 text-xs text-fg-muted">{t("You usually have")}</p>
          <ul className="divide-y divide-border">
            {usual.map((r) => (
              <li key={r.id} className="flex items-center gap-2.5 py-1.5">
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2">{foodEmoji(r.description)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{r.description}</span>
                  <span className="block truncate text-xs text-fg-muted tabular-nums">{[r.quantity, r.grams ? `${Math.round(r.grams)} g` : null, r.calories != null ? `${r.calories} kcal` : null].filter(Boolean).join(" · ")}</span>
                </span>
                <button type="button" disabled={pending} onClick={() => again(r)} className="pressable grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent" aria-label={t("Add {name}", { name: r.description })}>
                  <Plus className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {regular.length > 1 ? (
            <Button size="sm" variant="secondary" disabled={pending} onClick={addAll}>
              {t("Add all {n} · {kcal} kcal", { n: regular.length, kcal: regular.reduce((a, r) => a + (r.calories ?? 0), 0) })}
            </Button>
          ) : null}
        </div>
      ) : null}
      {loading ? <p className="text-xs text-fg-muted">Searching…</p> : null}
      {query.length >= 2 && (recentHits.length || hits.length) ? (
        <ul className="max-h-72 divide-y divide-border overflow-auto rounded-xl border border-border bg-surface text-sm">
          {recentHits.map((r) => (
            <li key={`r-${r.id}`}>
              <button type="button" disabled={pending} onClick={() => again(r)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-surface-2">
                <span className="min-w-0 truncate">{r.description}{r.quantity ? <span className="text-fg-muted"> · {r.quantity}</span> : null}</span>
                <span className="shrink-0 text-xs text-accent">recent · {r.calories ?? "–"} kcal · tap to add</span>
              </button>
            </li>
          ))}
          {hits.map((h, i) => (
            <li key={`${h.ref.kind}-${"key" in h.ref ? h.ref.key : h.ref.id}-${i}`}>
              <button type="button" onClick={() => setPicked(h)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-surface-2">
                <span className="min-w-0 truncate">{h.name}</span>
                <span className="shrink-0 text-xs text-fg-muted">
                  {h.perServing?.calories != null ? `${Math.round(h.perServing.calories)} kcal/serving` : h.per100?.calories != null ? `${Math.round(h.per100.calories)} kcal/100 g` : ""} · {h.source}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : query.length >= 2 && !loading ? (
        <p className="text-xs text-fg-muted">Nothing found. Describe it in the box below and AI will work it out.</p>
      ) : null}
    </div>
  );
}

/** "Have it again": your most-logged foods, one tap each (into the meal they're usually had at), with Undo. */
export function AgainChips({ ownerId, day, foods }: { ownerId: string; day: LogDay; foods: RecentFood[] }) {
  const { toast } = useToast();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-1.5">
      {foods.map((f) => (
        <button
          key={f.id}
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await repeatFood(f.id, ownerId, f.meal, eatenAtFor(day, f.meal));
              if (res.error) return toast(res.error, { tone: "error" });
              toast(`${f.description} added to ${MEAL_META[f.meal].label}${f.calories != null ? ` · ${f.calories} kcal` : ""}`, { kind: "food", undo: res.id ? () => undoFoodEntries([res.id!]) : undefined });
            })
          }
          className="pressable rounded-full border border-border px-3 py-1 text-sm hover:border-accent hover:text-accent"
        >
          + {f.description} <span className="text-fg-muted">{f.calories ?? ""}</span>
        </button>
      ))}
    </div>
  );
}
