"use client";

import { useEffect, useOptimistic, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { setDiaryOption } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

type Key = "plan" | "ideas" | "water";
const OPTIONS: { key: Key; name: string; hint: string }[] = [
  { key: "plan", name: "Show plan meals", hint: "Suggestions from your body plan" },
  { key: "ideas", name: "Show protein ideas", hint: "When you're short on protein" },
  { key: "water", name: "Show water buttons", hint: "Quick water on the summary" },
];

/** ⋯ on the diary: what to show there. Saved to your account. */
export function DiaryOptions({ hidden }: { hidden: string[] }) {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const { toast } = useToast();
  const asked = params.has("options");
  const [open, setOpen] = useState(false);
  const [off, setOff] = useOptimistic(hidden);
  const [, start] = useSafeTransition();

  useEffect(() => {
    if (!asked) return;
    const timer = window.setTimeout(() => setOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [asked]);

  const close = () => {
    setOpen(false);
    if (asked) router.replace(path, { scroll: false });
  };
  const toggle = (key: Key) => {
    const show = off.includes(key);
    start(async () => {
      setOff(show ? off.filter((k) => k !== key) : [...off, key]);
      const r = await setDiaryOption(key, show);
      if (r.error) toast(r.error, { tone: "error" });
    });
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t("Diary options")} className="pressable grid size-9 place-items-center rounded-full bg-surface-2">
        <MoreHorizontal className="size-4" aria-hidden />
      </button>
      <Sheet open={open} onClose={close} title={t("Diary options")}>
        <ul className="divide-y divide-border">
          {OPTIONS.map((o) => {
            const on = !off.includes(o.key);
            return (
              <li key={o.key}>
                <button type="button" role="switch" aria-checked={on} onClick={() => toggle(o.key)} className="flex w-full items-center gap-3 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{t(o.name)}</span>
                    <span className="block text-xs text-fg-muted">{t(o.hint)}</span>
                  </span>
                  <span aria-hidden className={cx("relative h-6 w-11 shrink-0 rounded-full transition-colors", on ? "bg-accent" : "bg-surface-2")}>
                    <span className={cx("absolute top-0.5 size-5 rounded-full bg-surface shadow transition-[left]", on ? "left-[22px]" : "left-0.5")} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-border pt-3 text-xs text-fg-muted">{t("Workout suggestions stay as they are. Plan meals are still on the Plan page.")}</p>
      </Sheet>
    </>
  );
}
