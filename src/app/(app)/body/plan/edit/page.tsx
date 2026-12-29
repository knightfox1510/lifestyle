import Link from "next/link";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { dowOf, loadPlan } from "@/lib/recomp";
import { routinesOf } from "@/modules/fitness/circuit";
import { ProgramEditor } from "@/components/program/program-editor";
import { EmptyState, buttonClass } from "@/components/ui";

export const metadata = { title: "Edit program" };

export default async function EditProgramPage({ searchParams }: PageProps<"/body/plan/edit">) {
  const session = await getSession();
  const t = await getT(session);
  const plan = await loadPlan(session, session.userId);
  if (!plan) return <EmptyState title={t("No plan yet")}><Link href="/body/plan" className={buttonClass("primary", "md")}>{t("Make my plan")}</Link></EmptyState>;
  const { day } = await searchParams;
  const start = typeof day === "string" && /^[0-6]$/.test(day) ? Number(day) : dowOf(todayIn(session.profile.timezone));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="font-display text-[24px] leading-tight">{t("Edit program")}</h2>
        <Link href="/body/plan" className="rounded-full bg-surface-2 px-3 py-1.5 text-[13px]">{t("Close")}</Link>
      </div>
      <ProgramEditor week={plan.week} routines={routinesOf(plan.setup.routines)} start={start} />
    </div>
  );
}
