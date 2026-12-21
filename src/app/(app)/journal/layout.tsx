import { ModuleShell } from "@/components/module-shell";

export default function JournalLayout({ children }: LayoutProps<"/journal">) {
  return (
    <ModuleShell moduleKey="journal" area="planner" subtitle="A few words and a mood each day. Your year fills in as you go. Private to you unless you share it.">
      {children}
    </ModuleShell>
  );
}
