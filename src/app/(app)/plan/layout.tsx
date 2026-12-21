import { ModuleShell } from "@/components/module-shell";

export default function PlanLayout({ children }: LayoutProps<"/plan">) {
  return (
    <ModuleShell moduleKey="goals" subtitle="Your goals for the year, with the steps that get you there. Private unless you share them; shared goals are for you both.">
      {children}
    </ModuleShell>
  );
}
