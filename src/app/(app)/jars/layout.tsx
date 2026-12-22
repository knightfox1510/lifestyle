import { ModuleShell } from "@/components/module-shell";
import { PathHero } from "@/components/path-hero";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export default async function JarsLayout({ children }: LayoutProps<"/jars">) {
  const t = await getT(await getSession());
  return (
    <ModuleShell moduleKey="jars" area="planner" hero={<PathHero heroes={[{ path: "/jars", title: t("Fill the jars"), subtitle: t("You type in what you put aside: Daybeat never connects to a bank.") }]} />} subtitle="Savings jars. You type in what you put aside: Daybeat never connects to a bank. Private unless you share it; shared jars are for you both.">
      {children}
    </ModuleShell>
  );
}
