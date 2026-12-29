"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Camera, PenLine, ScanBarcode, Sparkles } from "lucide-react";
import type { PersonPortion } from "@/components/nutrition-ui";
import type { Meal } from "@/lib/types";
import type { LogDay } from "@/modules/food/meta";
import { useT } from "@/lib/i18n/client";
import { FoodAiAdd } from "./food-ai-add";
import { ManualFoodForm } from "./manual-food-form";
import { FoodQuickSearch, type RecentFood } from "./quick-search";
import type { PlateItem } from "./plate";

const TILE = "pressable flex flex-col items-center gap-1 rounded-2xl bg-surface py-2.5 text-[12px] font-medium shadow-[0_0_0_1px_var(--border)]";

/**
 * Search first (with what you usually have), with photo, describe, scan and
 * typing the numbers one tap away. `extra` holds Indian dishes and restaurants.
 */
export function FoodAddPanel({ ownerId, people, day, meal, recent, extra, plating, onPlate }: { ownerId: string; people: PersonPortion[]; day: LogDay; meal: Meal; recent: RecentFood[]; extra?: ReactNode; plating: boolean; onPlate: (item: Omit<PlateItem, "id">) => void }) {
  const t = useT();
  const [mode, setMode] = useState<"search" | "ai" | "manual">("search");

  if (mode !== "search") {
    return (
      <div className="space-y-2.5">
        <button type="button" onClick={() => setMode("search")} className="pressable -ml-1 flex items-center gap-1 rounded-full px-2 py-1 text-sm text-fg-muted">
          <ArrowLeft className="size-4" aria-hidden /> {t("Back to search")}
        </button>
        {mode === "ai" ? <FoodAiAdd ownerId={ownerId} people={people} day={day} meal={meal} recent={recent} /> : <ManualFoodForm ownerId={ownerId} day={day} meal={meal} />}
      </div>
    );
  }

  const tiles = (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-2">
        <button type="button" className={TILE} onClick={() => setMode("ai")}><Camera className="size-5" aria-hidden />{t("Photo")}</button>
        <button type="button" className={TILE} onClick={() => setMode("ai")}><Sparkles className="size-5" aria-hidden />{t("Describe")}</button>
        <Link href="/food/product" className={TILE}><ScanBarcode className="size-5" aria-hidden />{t("Scan")}</Link>
        <button type="button" className={TILE} onClick={() => setMode("manual")}><PenLine className="size-5" aria-hidden />{t("Type it in")}</button>
      </div>
      {extra ? <div className="flex flex-wrap gap-x-5 gap-y-1.5 px-1">{extra}</div> : null}
    </div>
  );
  return <FoodQuickSearch ownerId={ownerId} people={people} day={day} meal={meal} recent={recent} actions={tiles} plating={plating} onPlate={onPlate} />;
}
