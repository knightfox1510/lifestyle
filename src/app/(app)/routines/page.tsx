import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { ScreenHero } from "@/components/blocks";
import { loadRoutines } from "@/lib/routines";
import { RoutineRunner } from "@/components/routines/runner";
import { AddRoutine, EditRoutine } from "@/components/routines/editor";
import { isComplete } from "@/modules/routines";

export const metadata = { title: "Routines" };

/** Morning and evening checklists you run through in one go. Yours only. */
export default async function RoutinesPage() {
  const session = await getSession();
  const t = await getT(session);
  const today = todayIn(session.profile.timezone);
  const [list, { data: habits }] = await Promise.all([
    loadRoutines(session, today),
    session.isModuleEnabled("habits") ? session.supabase.from("habits").select("id, name").eq("owner_id", session.userId).eq("active", true).order("sort") : Promise.resolve({ data: [] }),
  ]);
  const PART = { morning: t("Morning"), evening: t("Evening"), any: t("Any time") } as const;
  return (
    <div className="space-y-4">
      <ScreenHero title={t("Routines")} subtitle={t("A few things you do every morning or evening, ticked off in one go. Each step logs where it belongs.")} />
      {list.map((r) => {
        const all = isComplete(r.steps, r.done);
        return (
          <section key={r.id} className="space-y-2">
            <div className="flex items-center gap-3 rounded-[22px] bg-surface p-4 shadow-[0_0_0_1px_var(--border)]">
              <span className="text-[30px]" aria-hidden>{r.emoji ?? "✨"}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-semibold">{r.name}</p>
                <p className="text-[12px] text-fg-muted">{PART[r.part]} · {all ? t("Done today ✓") : t("{n} of {m} today", { n: r.done.filter((k) => r.steps.some((s) => s.key === k)).length, m: r.steps.length })}</p>
              </div>
              <EditRoutine routine={r} habits={(habits ?? []) as { id: string; name: string }[]} />
              <RoutineRunner routine={r} ownerId={session.userId} label={all ? t("Run again") : undefined} />
            </div>
          </section>
        );
      })}
      <AddRoutine has={list.map((r) => r.part)} />
    </div>
  );
}
