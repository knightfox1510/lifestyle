import { ModuleShell } from "@/components/module-shell";
import { PathHero } from "@/components/path-hero";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export default async function WearablesLayout({ children }: LayoutProps<"/wearables">) {
  const t = await getT(await getSession());
  return (
    <ModuleShell
      moduleKey="wearables" area="body"
      hero={<PathHero heroes={[{ path: "/wearables", title: t("Recovery"), subtitle: t("Sleep, HRV and resting heart rate against your own normal.") }]} />}
      subtitle="Steps, sleep and heart rate from your band. Import a Zepp/Amazfit export, set up an automatic sync, or type it in."
    >
      {children}
    </ModuleShell>
  );
}
