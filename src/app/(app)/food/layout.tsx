import { ModuleShell } from "@/components/module-shell";
import { PathHero } from "@/components/path-hero";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export default async function FoodLayout({ children }: LayoutProps<"/food">) {
  const t = await getT(await getSession());
  return (
    <ModuleShell
      hero={
        <PathHero
          heroes={[
            { path: "/food", title: t("Eat well"), subtitle: t("What you eat against your goals. Say it, snap it or type it."), compact: true },
            // The diary's other pages: the same compact top, titled with the page's own name.
            { path: "/food/report", title: t("Weekly report"), compact: true },
            { path: "/food/foods", title: t("My foods"), compact: true },
            { path: "/food/dishes", title: t("Indian dishes"), compact: true },
            { path: "/food/ideas", title: t("Meal ideas"), compact: true },
            { path: "/food/goals", title: t("Food targets"), compact: true },
          ]}
        />
      }
      moduleKey="food_diary" area="food"
      subtitle="What you eat against your goals. Describe it, say it or snap it, and AI estimates the calories and macros."
    >
      {children}
    </ModuleShell>
  );
}
