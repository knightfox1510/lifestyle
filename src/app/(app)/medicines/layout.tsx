import { ModuleShell } from "@/components/module-shell";

/** Medicines: Today's doses first. Safety checks are one tap away in the area tabs (Medicines · Supplements · Safety checks). */
export default async function MedicinesLayout({ children }: LayoutProps<"/medicines">) {
  return (
    <ModuleShell
      moduleKey="medicines" area="meds"
      subtitle="Prescriptions and short courses: today's doses, stock and refills."
      tabs={[
        { href: "/medicines", label: "Today" },
        { href: "/medicines/manage", label: "Medicines" },
        { href: "/medicines/history", label: "History" },
      ]}
    >
      {children}
    </ModuleShell>
  );
}
