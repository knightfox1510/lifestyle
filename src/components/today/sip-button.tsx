"use client";


import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { runOrQueue } from "@/lib/offline-queue";
import { logWater } from "@/lib/water-actions";
import { undoQuickLog } from "@/lib/quick-actions";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";
import { useSafeTransition } from "@/lib/use-safe";

/** The round "+" on the Water block: one glass (250 ml), with Undo. */
export function SipButton({ date, ownerId }: { date?: string; ownerId?: string }) {
  const [pending, start] = useSafeTransition();
  const { toast } = useToast();
  const router = useRouter();
  const t = useT();
  return (
    <button
      type="button"
      aria-label={t("Add a glass of water")}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await runOrQueue({ kind: "water", label: "+250 ml", args: { ml: 250, day: date, ownerId } }, () => logWater(250, date, ownerId));
          if ("queued" in r) return toast(t("+250 ml saved offline. It syncs when you're back online."), { kind: "water" });
          if (r.error) return toast(r.error, { tone: "error" });
          toast(r.message ?? "+250 ml", { kind: "water", undo: r.id ? () => undoQuickLog("water", r.id!).then((res) => { router.refresh(); return res; }) : undefined });
        })
      }
      className={cx("pressable relative z-10 grid size-11 place-items-center rounded-full bg-white text-blue shadow-[0_6px_16px_-8px_rgb(0_0_0/.5)] disabled:opacity-60", pending && "[animation:pop_.4s_ease-out]")}
    >
      <Plus className="size-6" strokeWidth={2.6} aria-hidden />
    </button>
  );
}
