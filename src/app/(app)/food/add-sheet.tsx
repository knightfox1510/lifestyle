"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cx } from "@/components/ui";
import { Sheet } from "@/components/sheet";
import type { PersonPortion } from "@/components/nutrition-ui";
import type { Meal } from "@/lib/types";
import { MEAL_META, MEAL_ORDER, mealForHour, type LogDay } from "@/modules/food/meta";
import { useT } from "@/lib/i18n/client";
import { FoodAddPanel } from "./food-add-panel";
import type { RecentFood } from "./quick-search";
import { CopyPicker, type CopySource } from "./copy-picker";
import { PlateView } from "./plate-view";
import type { PlateItem } from "./plate";

const AddFood = createContext<(meal?: Meal) => void>(() => {});
export const useAddFood = () => useContext(AddFood);

/**
 * The diary's one place to add food: a sheet with the meal picked (by the time
 * of day unless a meal card asked for it). Also opens from /food?add=1 (the
 * ＋ button and the home-screen shortcut) and /food?meal=lunch (reminders).
 */
export function AddFoodProvider({ ownerId, people, day, recent, copies, extra, children }: {
  ownerId: string;
  people: PersonPortion[];
  day: LogDay;
  recent: RecentFood[];
  /** What can be copied into each meal. */
  copies: Partial<Record<Meal, CopySource[]>>;
  extra?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [meal, setMeal] = useState<Meal | null>(null);
  const [plate, setPlate] = useState<PlateItem[]>([]);
  const nextId = useRef(0);
  // The meal and day an unfinished plate was left on.
  const left = useRef("");
  const asked = params.get("meal");
  const wants = params.has("add") || MEAL_ORDER.includes(asked as Meal);

  /** A plate left unlogged is only kept for the same meal and day. */
  const open = (m?: Meal) => {
    const next = m ?? mealForHour(new Date().getHours());
    if (left.current && left.current !== `${day.date}|${next}`) setPlate([]);
    left.current = "";
    setMeal(next);
  };

  useEffect(() => {
    if (!wants && window.location.hash !== "#add") return;
    const timer = window.setTimeout(() => open(MEAL_ORDER.find((m) => m === asked)), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opens once per link, not on every render
  }, [wants, asked]);

  const close = () => {
    left.current = meal ? `${day.date}|${meal}` : "";
    setMeal(null);
    if (wants || window.location.hash === "#add") router.replace(day.date === day.today ? path : `${path}?date=${day.date}`, { scroll: false });
  };

  return (
    <AddFood.Provider value={open}>
      {children}
      <Sheet open={meal !== null} onClose={close} title={t("Add food")}>
        {meal ? (
          <div className="min-h-[60dvh] space-y-2.5">
            <div role="radiogroup" aria-label={t("Meal")} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
              {MEAL_ORDER.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={meal === m} onClick={() => setMeal(m)} className={cx("pressable shrink-0 rounded-full px-3.5 py-2 text-[13px] font-medium", meal === m ? "bg-accent-soft text-accent shadow-[0_0_0_1px_var(--accent)]" : "bg-surface-2")}>
                  {t(MEAL_META[m].label)}
                </button>
              ))}
            </div>
            {copies[meal]?.length ? (
              <div className="space-y-1.5">
                {copies[meal].map((c) => (
                  <CopyPicker key={`${meal}-${c.key}`} source={c} ownerId={ownerId} people={people} meal={meal} date={day.date} onDone={close} />
                ))}
              </div>
            ) : null}
            <FoodAddPanel
              key={meal}
              ownerId={ownerId}
              people={people}
              day={day}
              meal={meal}
              recent={recent}
              extra={extra}
              plating={plate.length > 0}
              onPlate={(item) => setPlate((xs) => [...xs, { ...item, id: ++nextId.current }])}
            />
            <PlateView items={plate} onChange={setPlate} me={ownerId} people={people} meal={meal} day={day} onLogged={close} />
          </div>
        ) : null}
      </Sheet>
    </AddFood.Provider>
  );
}
