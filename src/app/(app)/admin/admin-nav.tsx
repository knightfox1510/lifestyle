import Link from "next/link";
import { cx } from "@/components/ui";

/** Overview · Health check · AI use. */
export function AdminNav({ at }: { at: "overview" | "health" | "ai" | "catalog" }) {
  const items = [["overview", "/admin", "Overview"], ["health", "/admin/health", "Health check"], ["ai", "/admin/ai", "AI use & cost"], ["catalog", "/admin/catalog", "Food list"]] as const;
  return (
    <nav className="flex gap-1.5 overflow-x-auto" aria-label="Admin">
      {items.map(([k, href, label]) => (
        <Link key={k} href={href} aria-current={at === k ? "page" : undefined} className={cx("pressable shrink-0 rounded-full px-4 py-2 text-[14px] font-semibold", at === k ? "bg-ink text-cream" : "bg-surface-2")}>{label}</Link>
      ))}
    </nav>
  );
}
