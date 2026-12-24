import { ModuleShell } from "@/components/module-shell";
import { PathHero } from "@/components/path-hero";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export default async function FoodLayout({ children }: LayoutProps<"/food">) {
  const t = await getT(await getSession());
  return (
    <ModuleShell
      hero={<PathHero heroes={[{ path: "/food", title: t("Eat well"), subtitle: t("What you eat against your goals. Say it, snap it or type it.") }]} />}
      moduleKey="food_diary" area="food"
      subtitle="What you eat against your goals. Describe it, say it or snap it, and AI estimates the calories and macros."
      tabs={[
        { href: "/food", label: "Diary" },
        { href: "/food/report", label: "Weekly report" },
        { href: "/food/foods", label: "My foods" },
        { href: "/food/dishes", label: "Indian dishes" },
        { href: "/food/ideas", label: "Meal ideas" },
        { href: "/food/goals", label: "Targets" },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
