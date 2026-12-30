"use client";


import { Check } from "lucide-react";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { markPlannedTestDone } from "@/app/(app)/medical/actions";
import { useSafeTransition } from "@/lib/use-safe";

/** Done, from Today: a repeating test moves to its next date, a one-off is cleared. */
export function PlannedTestDone({ id, ownerId, title }: { id: string; ownerId: string; title: string }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  return (
    <Button type="button" size="sm" variant="ghost" pending={pending} aria-label={t("Mark {what} done", { what: title })} onClick={() => start(async () => {
      const r = await markPlannedTestDone(id, ownerId);
      toast(r.error ?? r.message ?? t("Done"), r.error ? { tone: "error" } : { kind: "save" });
    })}>
      <Check className="size-4" aria-hidden /> {t("Done")}
    </Button>
  );
}
