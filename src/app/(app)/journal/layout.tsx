import { ModuleShell } from "@/components/module-shell";
import { PathHero } from "@/components/path-hero";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";

export default async function JournalLayout({ children }: LayoutProps<"/journal">) {
  const session = await getSession();
  const t = await getT(session);
  const year = todayIn(session.profile.timezone).slice(0, 4);
  return (
    <ModuleShell
      moduleKey="journal"
      area="planner"
      hero={<PathHero heroes={[{ path: "/journal", title: t("{year}, in pixels", { year }), subtitle: t("A few words and a mood each day. Private to you unless you share it.") }]} />}
      subtitle="A few words and a mood each day. Your year fills in as you go. Private to you unless you share it."
    >
      {children}
    </ModuleShell>
  );
}
