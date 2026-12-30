"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import type { CycleMode } from "@/modules/cycle/logic";
import { setCycleMode } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

const MODES: [CycleMode, string, string][] = [
  ["periods", "🩸", "Tracking periods"],
  ["conceive", "🌱", "Trying to conceive"],
  ["pregnant", "🤰", "Pregnant"],
];

/** What the tracker is for right now. Pregnant asks for the due date (or the last period's first day). */
export function ModePicker({ mode, dueDate }: { mode: CycleMode; dueDate: string | null }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [picked, setPicked] = useState<CycleMode>(mode);
  const [due, setDue] = useState(dueDate ?? "");
  const [lmp, setLmp] = useState("");
  const save = (m: CycleMode) => start(async () => {
    const r = await setCycleMode({ mode: m, dueDate: m === "pregnant" && due ? due : null, lastPeriod: m === "pregnant" && !due && lmp ? lmp : null });
    toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
    if (!r.error) router.refresh();
  });
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label={t("What are you tracking?")} className="grid grid-cols-3 gap-1.5">
        {MODES.map(([m, icon, label]) => (
          <button key={m} type="button" role="radio" aria-checked={picked === m} disabled={pending}
            onClick={() => { setPicked(m); if (m !== "pregnant" && m !== mode) save(m); }}
            className={cx("pressable flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-[12px] font-medium", picked === m ? "bg-ink text-cream" : "bg-surface-2")}>
            <span className="text-lg" aria-hidden>{icon}</span>{t(label)}
          </button>
        ))}
      </div>
      {picked === "pregnant" ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label={t("Due date")}><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
          <Field label={t("Or: first day of your last period")}><Input type="date" value={lmp} onChange={(e) => setLmp(e.target.value)} disabled={Boolean(due)} /></Field>
          <Button pending={pending} disabled={!due && !lmp} onClick={() => save("pregnant")}>{t("Save")}</Button>
        </div>
      ) : null}
    </div>
  );
}
