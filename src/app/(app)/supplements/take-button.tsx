"use client";

import { useState } from "react";
import { runOrQueue } from "@/lib/offline-queue";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { toggleSupplement } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";
import { safely } from "@/lib/offline-safe";

/** One-tap "Take" for a supplement on a day, with Undo. */
export function SupplementTakeButton({ supplementId, ownerId, date, name, taken = false }: { supplementId: string; ownerId: string; date: string; name: string; taken?: boolean }) {
  const t = useT();
  const { toast } = useToast();
  const [done, setDone] = useState(taken);
  const [pending, start] = useSafeTransition();
  const set = (value: boolean) =>
    start(async () => {
      setDone(value);
      const r = await safely(async () => value
        ? await runOrQueue({ kind: "supplement", label: `${name} taken`, args: { supplementId, ownerId, date } }, () => toggleSupplement(supplementId, ownerId, date, true))
        : await toggleSupplement(supplementId, ownerId, date, false));
      if ("queued" in r) toast(`${t("{name} taken", { name })} · saved offline`, { kind: "dose" });
      else if (r.error) {
        setDone(!value);
        toast(r.error, { tone: "error" });
      } else if (value) toast(t("{name} taken", { name }), { undo: () => toggleSupplement(supplementId, ownerId, date, false) });
    });
  return done ? (
    <Button size="sm" variant="ghost" disabled={pending} onClick={() => set(false)} className="fx-pop text-accent">
      ✓ {t("Taken")}
    </Button>
  ) : (
    <Button size="sm" pending={pending} onClick={() => set(true)}>
      {t("Take")}
    </Button>
  );
}
