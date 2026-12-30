"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import type { BodyRecapNote } from "@/lib/ai/body-recap-schema";
import { buttonClass, cx } from "@/components/ui";
import { InkCard } from "@/components/blocks";
import { useT } from "@/lib/i18n/client";
import { useSafeTransition } from "@/lib/use-safe";

/** "What the coach thinks": an AI note on the month, written from the numbers only (never photos). */
export function RecapNote({ month }: { month: string }) {
  const t = useT();
  const [note, setNote] = useState<BodyRecapNote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useSafeTransition();
  const ask = () =>
    start(async () => {
      setError(null);
      const res = await fetch("/api/ai/body-recap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ month }) });
      const j = await res.json().catch(() => ({ error: t("The AI request failed. Try again in a moment.") }));
      if (!res.ok || j.error) setError(j.error ?? t("The AI request failed. Try again in a moment."));
      else setNote(j as BodyRecapNote);
    });
  if (!note) {
    return (
      <div className="space-y-1.5">
        <button type="button" onClick={ask} disabled={pending} className={cx(buttonClass("primary"), "w-full")}>
          <Sparkles className="size-4" aria-hidden /> {pending ? t("Reading your month…") : t("Ask the coach about this month")}
        </button>
        <p className="text-center text-[12px] text-fg-muted">{error ?? t("Uses your numbers only, never your photos.")}</p>
      </div>
    );
  }
  return (
    <InkCard kicker={t("The coach's note")}>
      <p className="text-[14px] leading-relaxed">{note.summary}</p>
      {note.went_well.length ? (
        <>
          <p className="mt-3 text-[12px] font-semibold text-mint">{t("Went well")}</p>
          <ul className="mt-1 space-y-1 text-[13px]">{note.went_well.map((x, i) => <li key={i}>• {x}</li>)}</ul>
        </>
      ) : null}
      {note.next_month.length ? (
        <>
          <p className="mt-3 text-[12px] font-semibold text-yellow">{t("Next month")}</p>
          <ul className="mt-1 space-y-1 text-[13px]">{note.next_month.map((x, i) => <li key={i}>• {x}</li>)}</ul>
        </>
      ) : null}
    </InkCard>
  );
}
