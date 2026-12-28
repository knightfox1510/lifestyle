import { ModuleShell } from "@/components/module-shell";
import { PathHero } from "@/components/path-hero";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export default async function BodyLayout({ children }: LayoutProps<"/body">) {
  const t = await getT(await getSession());
  return (
    <ModuleShell
      hero={<PathHero heroes={[{ path: "/body", title: t("Lose fat, keep muscle"), subtitle: t("Weight, measurements and strength over time, against your target and what you eat."), scene: "peaks", compact: true }, { path: "/body/plan", title: t("Your program"), subtitle: t("Your week, your days and what the numbers are based on. Change any part of it."), scene: "peaks", compact: true }]} />}
      tabsHideOn={["/body/plan"]}
      moduleKey="body_recomp" area="body"
      subtitle="Weight, measurements and vitals over time, against your target and the calories you eat."
      tabs={[
        { href: "/body", label: "Progress" },
        { href: "/body/photos", label: "Photos" },
        { href: "/body/recap", label: "Monthly" },
        { href: "/body/vitals", label: "Vitals" },
        { href: "/body/coach", label: "AI coach" },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
