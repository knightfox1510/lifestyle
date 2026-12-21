import { ModuleShell } from "@/components/module-shell";

export default function ChoresLayout({ children }: LayoutProps<"/chores">) {
  return (
    <ModuleShell moduleKey="chores" subtitle="Who does what around the house, with points so the load stays fair. Shared by everyone in the household.">
      {children}
    </ModuleShell>
  );
}
