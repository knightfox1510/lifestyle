import { ModuleShell } from "@/components/module-shell";
import { PathHero } from "@/components/path-hero";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export default async function MedicinesLayout({ children }: LayoutProps<"/medicines">) {
  const t = await getT(await getSession());
  return (
    <ModuleShell
      hero={<PathHero heroes={[{ path: "/medicines", title: t("Doses, on time"), subtitle: t("Today's doses, stock and refills.") }]} />}
      moduleKey="medicines" area="meds"
      subtitle="Prescriptions and short courses: today's doses, stock and refills."
      tabs={[
        { href: "/medicines", label: "Today" },
        { href: "/medicines/manage", label: "Medicines" },
        { href: "/medicines/history", label: "History" },
        { href: "/medicines/checks", label: "Safety checks" },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
