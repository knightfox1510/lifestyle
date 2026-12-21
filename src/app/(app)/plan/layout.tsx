import { ModuleShell } from "@/components/module-shell";
import { PlanHero } from "@/components/goals/plan-hero";

const TABS = [
  { href: "/plan", label: "Goals" },
  { href: "/plan/tasks", label: "Tasks" },
  { href: "/plan/focus", label: "Focus" },
  { href: "/plan/review", label: "Review" },
];

export default function PlanLayout({ children }: LayoutProps<"/plan">) {
  return (
    <ModuleShell moduleKey="goals" area="planner" tabs={TABS} hero={<PlanHero />} subtitle="Your goals for the year, with the steps that get you there. Private unless you share them; shared goals are for you both.">
      {children}
    </ModuleShell>
  );
}
