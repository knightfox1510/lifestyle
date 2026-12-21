import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { loadGoals } from "@/lib/goals";
import { FocusTimer } from "@/components/goals/focus-timer";

export const metadata = { title: "Focus" };

export default async function FocusPage({ searchParams }: PageProps<"/plan/focus">) {
  const session = await getSession();
  const t = await getT(session);
  const tz = session.profile.timezone;
  const { goal } = await searchParams;
  const all = await loadGoals(session);
  const goals = all.filter((g) => g.goal.status === "active").map((g) => ({ id: g.goal.id, title: g.goal.title }));
  return (
    <div className="space-y-4">
      <Link href="/plan" className="pressable inline-flex items-center gap-1 text-[14px] text-fg-muted"><ChevronLeft className="size-4" aria-hidden /> {t("Plan")}</Link>
      <FocusTimer goals={goals} initialGoalId={typeof goal === "string" ? goal : null} tz={tz} today={todayIn(tz)} />
    </div>
  );
}
