"use client";

import { useOptimistic, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { cx } from "@/components/ui";
import { useToast, haptic } from "@/components/toaster";
import { Confetti } from "@/components/today/celebrate";
import { useT } from "@/lib/i18n/client";
import { Burst } from "@/components/goals/burst";
import { toggleMilestone } from "@/app/(app)/plan/actions";
import { useSafeTransition } from "@/lib/use-safe";

export type NextStep = { id: string; title: string; goalId: string; goalTitle: string; color: string; due: string; overdue: boolean };

/**
 * The next step of each goal, one tap to tick. Used on Plan and as a Today
 * widget. A ticked step ticks off at once; the server catches up behind it.
 */
export function NextSteps({ steps, canWrite = true }: { steps: NextStep[]; canWrite?: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const [ticked, setTicked] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  const [, start] = useSafeTransition();
  const [burst, setBurst] = useState<string | null>(null);
  const [confetti, setConfetti] = useState(0);

  function tick(s: NextStep) {
    start(async () => {
      setTicked(s.id);
      haptic(10);
      setBurst(s.id);
      const r = await toggleMilestone(s.id, true);
      if (r.error) return void toast(r.error, { tone: "error" });
      if (r.goalDone) {
        haptic([15, 60, 15]);
        setConfetti((n) => n + 1);
        setTimeout(() => setConfetti(0), 2400);
        toast(t("Goal complete: {title}", { title: s.goalTitle }));
      }
    });
    setTimeout(() => setBurst(null), 900);
  }

  return (
    <>
      {confetti ? <Confetti seed={`next${confetti}`} /> : null}
      <ul className="space-y-2">
        {steps.map((s) => {
          const done = ticked.includes(s.id);
          return (
            <li key={s.id} className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => tick(s)}
                disabled={!canWrite || done}
                aria-label={t("Mark done: {title}", { title: s.title })}
                className={cx("pressable relative grid size-8 shrink-0 place-items-center rounded-full border-2 transition", done ? "border-accent bg-accent text-accent-fg" : "bg-bg text-transparent hover:border-accent")}
                style={done ? undefined : { borderColor: s.color }}
              >
                <Check className="size-4" strokeWidth={3} aria-hidden />
                {burst === s.id ? <Burst color={s.color} /> : null}
              </button>
              <Link href={`/plan/${s.goalId}`} className="min-w-0 flex-1">
                <span className={cx("block truncate text-[15px] font-medium", done && "text-fg-muted line-through")}>{s.title}</span>
                <span className="block truncate text-[12px] text-fg-muted">{s.goalTitle}</span>
              </Link>
              {s.due ? <span className={cx("shrink-0 text-[12px]", s.overdue ? "font-medium text-danger" : "text-fg-muted")}>{s.due}</span> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
