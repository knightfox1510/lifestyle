import { getSession } from "@/lib/session";
import { Badge, Card, PageHeader, buttonClass } from "@/components/ui";
import { MODULES } from "@/modules/registry";
import { InviteCreator } from "./invite-creator";
import { SoloButton } from "@/components/solo-toggle";
import { RenameHousehold } from "./forms";
import Link from "next/link";
import { leaveHousehold, removeMember, revokeInvite, switchHousehold } from "../actions";
import { ActionForm } from "@/components/action-form";

export const metadata = { title: "Household" };

export default async function HouseholdSettingsPage() {
  const session = await getSession();
  const isOwner = session.me.role === "owner";

  const { data: memberships } = await session.supabase.from("household_members").select("household_id, role").eq("user_id", session.userId);
  const { data: myHouseholds } = await session.supabase.from("households").select("id, name").in("id", (memberships ?? []).map((m: { household_id: string }) => m.household_id));
  const [{ data: invites }] = await Promise.all([
    session.supabase
      .from("invites")
      .select("id, code, expires_at")
      .eq("household_id", session.household.id)
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);

  const enabled = new Map(session.modules.map((m) => [m.module_key, m.enabled]));
  const available = MODULES.filter((m) => m.href && m.status === "available").length;
  const onCount = MODULES.filter((m) => m.href && m.status === "available" && (enabled.get(m.key) ?? false)).length;

  return (
    <>
      <PageHeader title="Household" subtitle={session.household.name} />
      <div className="space-y-4">
        {isOwner ? (
          <Card>
            <RenameHousehold name={session.household.name} />
          </Card>
        ) : null}

        <Card className="space-y-3">
          <h2 className="font-semibold">Members</h2>
          <ul className="divide-y divide-border">
            {session.members.map((m) => (
              <li key={m.user_id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  {m.display_name} {m.user_id === session.userId ? <span className="text-fg-muted">(you)</span> : null}
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone={m.role === "owner" ? "accent" : "neutral"}>{m.role}</Badge>
                  {isOwner && m.user_id !== session.userId ? (
                    <ActionForm action={removeMember.bind(null, m.user_id)}>
                      <button className={buttonClass("danger", "sm")}>Remove</button>
                    </ActionForm>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
          <InviteCreator />
          {isOwner && session.members.length === 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3 py-2 text-sm">
              <span className="text-fg-muted">{session.household.solo ? "Using Daybeat on your own: no prompts to invite a partner." : "On your own? Hide the prompts to invite a partner."}</span>
              <SoloButton solo={Boolean(session.household.solo)} />
            </div>
          ) : null}
          {invites && invites.length ? (
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Open invites</p>
              {invites.map((i: { id: string; code: string; expires_at: string }) => (
                <div key={i.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-mono tracking-widest">{i.code}</span>
                  <span className="flex items-center gap-2 text-xs text-fg-muted">
                    expires {new Date(i.expires_at).toLocaleDateString("en-IN")}
                    <ActionForm action={revokeInvite.bind(null, i.id)}>
                      <button className="text-danger hover:underline">Revoke</button>
                    </ActionForm>
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </Card>

        <Card className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Features</h2>
            <p className="text-sm text-fg-muted">{onCount} of {available} on for this household. Turn them on or off for everyone, or just for your own menus, in one place.</p>
          </div>
          <Link href="/settings/features" className={buttonClass("secondary", "sm")}>Choose features</Link>
        </Card>

        <Card className="space-y-2">
          <h2 className="font-semibold">Your households</h2>
          <ul className="divide-y divide-border text-sm">
            {(myHouseholds ?? []).map((h: { id: string; name: string }) => (
              <li key={h.id} className="flex items-center justify-between gap-2 py-2">
                <span>{h.name}</span>
                {h.id === session.household.id ? (
                  <Badge tone="accent">current</Badge>
                ) : (
                  <form action={switchHousehold.bind(null, h.id)}>
                    <button className={buttonClass("secondary", "sm")}>Switch</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          <Link href="/onboarding?new=1" className="text-sm text-accent hover:underline">+ Create or join another household (e.g. your parents&apos;)</Link>
        </Card>

        <form action={leaveHousehold}>
          <button className={buttonClass("danger")}>Leave household</button>
          <p className="mt-1 text-xs text-fg-muted">Your records stay yours; sharing with other members ends.</p>
        </form>
      </div>
    </>
  );
}
