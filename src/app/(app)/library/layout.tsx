import { ModuleShell } from "@/components/module-shell";

export default function LibraryLayout({ children }: LayoutProps<"/library">) {
  return (
    <ModuleShell moduleKey="library" area="planner" subtitle="Books, courses and articles: what you're reading, what's next, and what you finished this year. Private unless you share it.">
      {children}
    </ModuleShell>
  );
}
