"use client";


import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { toggleTask } from "@/app/(app)/plan/tasks-actions";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { buttonClass, cx } from "@/components/ui";
import { useSafeTransition } from "@/lib/use-safe";

/** Ticks a planned task off from Today's list. */
export function TaskTick({ taskId, title }: { taskId: string; title: string }) {
  const t = useT();
  const { toast } = useToast();
  const router = useRouter();
  const [pending, start] = useSafeTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={t("Mark {task} done", { task: title })}
      onClick={() => start(async () => {
        const r = await toggleTask(taskId, true);
        if (r.error) return toast(r.error, { tone: "error" });
        toast(t("Done: {task}", { task: title }), { undo: () => toggleTask(taskId, false).then((res) => { router.refresh(); return res; }) });
        router.refresh();
      })}
      className={cx(buttonClass("soft", "sm"), "gap-1")}
    >
      <Check className="size-4" aria-hidden /> {t("Done")}
    </button>
  );
}
