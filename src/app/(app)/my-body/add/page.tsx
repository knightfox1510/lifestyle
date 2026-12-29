import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { EmptyState } from "@/components/ui";
import { AddWorkoutScreen } from "./screen";

export const metadata = { title: "Add workout" };

export default async function AddWorkoutPage() {
  const session = await getSession();
  const t = await getT(session);
  if (!session.isModuleEnabled("fitness")) return <EmptyState title={t("Workouts are turned off")}>{t("Turn on Workouts in Settings → Features.")}</EmptyState>;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="font-display text-[24px] leading-tight">{t("Add workout")}</h2>
        <Link href="/my-body" className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px]">{t("Close")}</Link>
      </div>
      <AddWorkoutScreen />
    </div>
  );
}
