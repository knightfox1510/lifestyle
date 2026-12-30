"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { cx } from "@/components/ui";
import { setViewMode } from "@/app/(app)/view-actions";
import { useT } from "@/lib/i18n/client";
import { useSafeTransition } from "@/lib/use-safe";

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

function Avatar({ name, active }: { name: string; active: boolean }) {
  return (
    <span
      aria-hidden
      className={cx(
        "flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold uppercase",
        active ? "bg-accent-fg/20 text-accent-fg" : "bg-surface text-fg-muted",
      )}
    >
      {firstName(name).slice(0, 1)}
    </span>
  );
}

/** Whose data is on screen: you or your partner (partner view shows only what they shared). */
export function ViewSwitch({
  mode,
  meName,
  partnerName,
}: {
  mode: "me" | "partner";
  meName: string;
  partnerName: string | null;
}) {
  const [pending, start] = useSafeTransition();
  const t = useT();

  if (!partnerName) {
    return (
      <Link href="/settings/household" className="rounded-full border border-border px-3 py-1.5 text-xs text-fg-muted hover:bg-surface-2">
        {t("+ Invite partner")}
      </Link>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label={t("Whose data to show")}
      className={cx("flex items-center gap-1 rounded-full border border-border bg-surface-2 p-1 text-sm shadow-sm", pending && "opacity-60")}
    >
      {(
        [
          ["me", meName],
          ["partner", partnerName],
        ] as const
      ).map(([value, name]) => {
        const active = mode === value;
        return (
          <button
            key={value}
            role="radio"
            aria-checked={active}
            title={value === "me" ? t("Your own data") : t("{name}'s shared data", { name })}
            disabled={pending}
            onClick={() => !active && start(() => setViewMode(value))}
            className={cx(
              "flex min-h-9 max-w-36 items-center gap-1.5 rounded-full py-1 pl-1 pr-3 font-semibold transition active:scale-95",
              active ? "bg-accent text-accent-fg shadow" : "text-fg-muted hover:text-fg",
            )}
          >
            <Avatar name={name} active={active} />
            <span className="truncate">{firstName(name)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** A clear strip under the header while you're looking at your partner's data. */
export function PartnerViewBanner({ partnerName }: { partnerName: string }) {
  const [pending, start] = useSafeTransition();
  const t = useT();
  return (
    <div className="flex items-center justify-between gap-3 border-b border-accent/30 bg-accent-soft px-4 py-2 text-sm md:px-8 print:hidden">
      <span>
        👀 {t("Viewing {name}'s data", { name: firstName(partnerName) })}
      </span>
      <button disabled={pending} onClick={() => start(() => setViewMode("me"))} className="shrink-0 font-semibold text-accent underline-offset-2 hover:underline">
        {pending ? "…" : t("Back to mine")}
      </button>
    </div>
  );
}

/**
 * Phones: one avatar button in place of the two-name switch, so the top bar stays light.
 * It opens a small menu: your view, your partner's shared view, and sharing settings.
 */
export function PersonMenu({ mode, meName, partnerName }: { mode: "me" | "partner"; meName: string; partnerName: string | null }) {
  const [pending, start] = useSafeTransition();
  const [open, setOpen] = useState(false);
  const t = useT();
  const shown = mode === "partner" && partnerName ? partnerName : meName;
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={partnerName ? t("Whose data to show") : t("You")}
        className={cx("pressable flex h-10 items-center gap-1 rounded-full border border-border bg-surface-2 pl-1 pr-2", pending && "opacity-60")}
      >
        <span className={cx("flex size-8 items-center justify-center rounded-full text-[13px] font-semibold uppercase", mode === "partner" ? "bg-lilac text-fg" : "bg-accent text-accent-fg")}>{firstName(shown).slice(0, 1)}</span>
        {partnerName ? <span className="max-w-20 truncate text-[13px] font-semibold">{firstName(shown)}</span> : null}
        <ChevronDown className="size-4 text-fg-muted" aria-hidden />
      </button>
      {open ? (
        <>
          <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 top-12 z-50 w-60 rounded-2xl bg-surface p-1.5 text-[14px] shadow-[0_0_0_1px_var(--border),0_16px_40px_-12px_rgb(0_0_0/0.3)]">
            {partnerName ? (
              <>
                <p className="px-3 pb-1 pt-2 text-[12px] font-medium uppercase tracking-[0.06em] text-fg-muted">{t("Whose data to show")}</p>
                {([["me", meName, t("Your own data")], ["partner", partnerName, t("{name}'s shared data", { name: partnerName })]] as const).map(([value, name, hint]) => (
                  <button
                    key={value}
                    role="menuitemradio"
                    aria-checked={mode === value}
                    onClick={() => { setOpen(false); if (mode !== value) start(() => setViewMode(value)); }}
                    className={cx("flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left", mode === value ? "bg-accent-soft" : "hover:bg-surface-2")}
                  >
                    <Avatar name={name} active={false} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{firstName(name)}</span>
                      <span className="block text-[12px] text-fg-muted">{hint}</span>
                    </span>
                  </button>
                ))}
                <div className="my-1 border-t border-border" />
                <Link role="menuitem" href="/settings/sharing" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 hover:bg-surface-2">{t("Sharing")}</Link>
              </>
            ) : (
              <Link role="menuitem" href="/settings/household" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 hover:bg-surface-2">{t("+ Invite partner")}</Link>
            )}
            <div className="my-1 border-t border-border" />
            {/* You: your own numbers and settings (the sidebar's "You" group on desktop). */}
            {([["/targets", t("My targets")], ["/badges", t("Badges")], ["/digest/wrap", t("Your week")], ["/quiet", t("Quiet mode")], ["/settings", t("Settings")], ["/help", t("Help & feedback")]] as const).map(([href, label]) => (
              <Link key={href} role="menuitem" href={href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 hover:bg-surface-2">{label}</Link>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
