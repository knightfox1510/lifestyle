import Link from "next/link";
import { randomUUID } from "node:crypto";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { loadPlan } from "@/lib/recomp";
import { STARTER, routinesOf } from "@/modules/fitness/circuit";
import { RoutineEditor } from "@/components/program/routine-editor";
import { EmptyState, buttonClass } from "@/components/ui";

export const metadata = { title: "Cardio routine" };

export default async function RoutinePage({ searchParams }: PageProps<"/body/plan/routine">) {
  const session = await getSession();
  const t = await getT(session);
  const plan = await loadPlan(session, session.userId);
  if (!plan) return <EmptyState title={t("No plan yet")}><Link href="/body/plan" className={buttonClass("primary", "md")}>{t("Make my plan")}</Link></EmptyState>;
  const { id, day } = await searchParams;
  const found = typeof id === "string" ? routinesOf(plan.setup.routines).find((r) => r.id === id) : null;
  const routine = found ?? { ...STARTER, id: randomUUID(), name: "My circuit" };
  const days = found ? plan.week.filter((w) => w.circuits?.includes(found.id)).map((w) => w.dow) : typeof day === "string" && /^[0-6]$/.test(day) ? [Number(day)] : [];
  return (
    <div className="space-y-3">
      <h2 className="px-1 font-display text-[24px] leading-tight">{found ? t("Cardio routine") : t("New routine")}</h2>
      <RoutineEditor key={found?.id ?? "new"} routine={routine} days={days} isNew={!found} />
    </div>
  );
}
