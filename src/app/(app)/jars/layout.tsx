import { ModuleShell } from "@/components/module-shell";

export default function JarsLayout({ children }: LayoutProps<"/jars">) {
  return (
    <ModuleShell moduleKey="jars" area="planner" subtitle="Savings jars. You type in what you put aside: Hearth never connects to a bank. Private unless you share it; shared jars are for you both.">
      {children}
    </ModuleShell>
  );
}
