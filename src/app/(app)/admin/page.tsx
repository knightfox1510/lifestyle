import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/admin";
import { adminStats } from "@/lib/admin-stats";
import { todayIn, shortDate } from "@/lib/dates";
import { Card } from "@/components/ui";
import { ScreenHero, StatChips } from "@/components/blocks";
import { MODULE_BY_KEY } from "@/modules/registry";
import { createAdminClient } from "@/lib/supabase/admin";
import { AnnounceForm } from "./announce-form";
import { AiAccessSwitch, GrantPlus } from "./plus-controls";
import { aiAccessMode } from "@/lib/plus";

export const metadata = { title: "Admin" };

/** For the app's admins (ADMIN_EMAILS): who's using it and how, and announcements. Counts only. */
export default async function AdminPage() {
  const session = await getSession();
  if (!isAdmin(session.email)) notFound();
  const today = todayIn(session.profile.timezone);
  const [s, { data: past }, mode] = await Promise.all([
    adminStats(today),
    createAdminClient().from("announcements").select("id, title, pushed, created_at").order("created_at", { ascending: false }).limit(5),
    aiAccessMode({ supabase: createAdminClient() }),
  ]);
  const peak = Math.max(1, ...s.signups.map((x) => x.n));
  return (
    <div className="space-y-4">
      <ScreenHero title="Admin" subtitle="People, usage and announcements. Counts and account details only: nobody's entries." />
      <StatChips items={[{ tone: "blue", value: String(s.users), label: "people" }, { tone: "green", value: String(s.active.week), label: "active this week" }, { tone: "yellow", value: String(s.households), label: "households" }, { tone: "lilac", value: String(s.couples), label: "couples" }]} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="text-[13px] font-semibold">Active</h2>
          <p className="text-[14px]">Today <b>{s.active.today}</b> · 7 days <b>{s.active.week}</b> · 30 days <b>{s.active.month}</b></p>
          <p className="text-[14px]">Notifications on: <b>{s.pushUsers}</b> · Phone widgets: <b>{s.widgetUsers}</b></p>
          <p className="text-[14px]">AI this month: <b>{s.ai.calls}</b> calls, <b>{s.ai.households}</b> households, <b>{(s.ai.tokens / 1000).toFixed(0)}k</b> tokens</p>
        </Card>
        <Card className="space-y-2">
          <h2 className="text-[13px] font-semibold">Sign-ups, last 8 weeks</h2>
          <ol className="flex h-20 items-end gap-1.5">
            {s.signups.map((w) => (
              <li key={w.week} className="flex h-full flex-1 flex-col justify-end text-center" title={`${shortDate(w.week)}: ${w.n}`}>
                <span className="block rounded-t-md bg-blue" style={{ height: `${Math.max(3, (w.n / peak) * 64)}px` }} />
                <span className="mt-1 text-[10px] text-fg-muted">{w.n}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">Features households have on</h2>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] sm:grid-cols-3">
          {s.modules.map(([k, n]) => <li key={k} className="flex justify-between gap-2"><span className="truncate">{MODULE_BY_KEY[k]?.name ?? k}</span><b className="tabular-nums">{n}</b></li>)}
        </ul>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-[13px] font-semibold">Plus and AI · {s.plusHouseholds} Plus {s.plusHouseholds === 1 ? "household" : "households"}</h2>
        <p className="text-[13px] text-fg-muted">Who gets AI on your Gemini key. Households with their own key always can. Give your own household Plus before switching to Plus only.</p>
        <AiAccessSwitch mode={mode} />
        <GrantPlus households={s.householdList} />
      </Card>
      <Card className="space-y-3">
        <h2 className="text-[13px] font-semibold">Announce something</h2>
        <AnnounceForm />
        {past?.length ? (
          <ul className="space-y-1 border-t border-border pt-2 text-[13px] text-fg-muted">
            {(past as { id: string; title: string; pushed: boolean; created_at: string }[]).map((a) => <li key={a.id}>{shortDate(a.created_at.slice(0, 10))} · {a.title}{a.pushed ? " · sent" : ""}</li>)}
          </ul>
        ) : null}
      </Card>
      <Card className="space-y-2">
        <h2 className="text-[13px] font-semibold">Newest people</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="text-fg-muted"><tr><th className="py-1 pr-3 font-medium">Name</th><th className="pr-3 font-medium">Email</th><th className="pr-3 font-medium">Household</th><th className="pr-3 font-medium">Joined</th><th className="font-medium">Last seen</th></tr></thead>
            <tbody className="divide-y divide-border">
              {s.recent.map((u) => (
                <tr key={u.id}><td className="py-1.5 pr-3">{u.name}</td><td className="pr-3">{u.email}</td><td className="pr-3">{u.household}</td><td className="pr-3 tabular-nums">{u.joined}</td><td className="tabular-nums">{u.lastSeen ?? "–"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
