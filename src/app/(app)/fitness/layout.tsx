import { ModuleShell } from "@/components/module-shell";
import { PathHero } from "@/components/path-hero";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export default async function FitnessLayout({ children }: LayoutProps<"/fitness">) {
  const t = await getT(await getSession());
  return (
    <ModuleShell
      moduleKey="fitness" area="body"
      hero={<PathHero heroes={[{ path: "/fitness", title: t("Train for the year"), subtitle: t("Your sessions next to your meetings, and how the weeks add up."), compact: true }]} />}
      subtitle="Every workout: gym, yoga, classes, runs and lifting, with a schedule, reminders and your year."
      tabs={[
        { href: "/fitness", label: "This week" },
        { href: "/fitness/strength", label: "Strength" },
        { href: "/fitness/classes", label: "Schedule" },
        { href: "/fitness/year", label: "Year" },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
