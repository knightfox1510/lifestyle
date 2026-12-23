import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/admin";
import { runHealthChecks, type Check } from "@/lib/admin-health";
import { Card } from "@/components/ui";
import { ScreenHero } from "@/components/blocks";
import { AdminNav } from "../admin-nav";

export const metadata = { title: "Health check" };
export const dynamic = "force-dynamic";

const ICON = { ok: "✅", warn: "⚠️", fail: "❌" } as const;

/** Is everything set up? Settings, database updates, the reminder job, payments, email, AI and the Android download. */
export default async function HealthPage() {
  const session = await getSession();
  if (!isAdmin(session.email)) notFound();
  const checks = await runHealthChecks(session.userId);
  const groups = [...new Set(checks.map((c) => c.group))];
  const n = (s: Check["status"]) => checks.filter((c) => c.status === s).length;
  return (
    <div className="space-y-4">
      <ScreenHero title="Health check" subtitle="Everything Daybeat needs, checked live. Secret values are never shown, only whether they're set." />
      <AdminNav at="health" />
      <p className="rounded-2xl bg-surface px-4 py-3 text-[15px] shadow-[0_0_0_1px_var(--border)]">
        <b>{n("ok")}</b> fine · <b>{n("warn")}</b> to look at · <b className={n("fail") ? "text-danger" : ""}>{n("fail")}</b> {n("fail") === 1 ? "problem" : "problems"}
      </p>
      {groups.map((g) => {
        const list = checks.filter((c) => c.group === g).sort((a, b) => "fwo".indexOf(a.status[0]) - "fwo".indexOf(b.status[0]));
        return (
          <Card key={g} className="space-y-1">
            <h2 className="text-[13px] font-semibold">{g}</h2>
            <ul className="divide-y divide-border">
              {list.map((c) => (
                <li key={c.label} className="flex gap-3 py-2 text-[14px]">
                  <span aria-label={c.status} className="shrink-0">{ICON[c.status]}</span>
                  <div className="min-w-0">
                    <p><b>{c.label}</b> <span className="text-fg-muted">{c.detail}</span></p>
                    {c.fix && c.status !== "ok" ? <p className="mt-0.5 text-[13px]">→ {c.fix}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}
