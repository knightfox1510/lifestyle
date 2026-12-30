"use client";


import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { setSolo } from "@/app/(app)/settings/actions";
import { useSafeTransition } from "@/lib/use-safe";

/** "Just me for now": one tap to stop the partner prompts (or bring them back). */
export function SoloButton({ solo, variant = "secondary" }: { solo: boolean; variant?: "secondary" | "ghost" }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  return (
    <Button type="button" size="sm" variant={variant} pending={pending} onClick={() => start(async () => { const r = await setSolo(!solo); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); router.refresh(); })}>
      {solo ? t("Show partner prompts again") : t("Just me for now")}
    </Button>
  );
}
