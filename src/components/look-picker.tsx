"use client";

import { useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useToast } from "@/components/toaster";
import { cx } from "@/components/ui";
import { LookEmblems } from "@/components/look-emblems";
import { LOOKS, LOOK_META, LOOK_PREVIEW, type Look } from "@/lib/looks";
import { MOTION_KEY, lookChanged } from "@/components/look-ambient";
import { paintLook, rememberAccountLook, setDeviceLook } from "@/components/look-sync";
import { saveLook } from "@/app/(app)/settings/actions";
import { useSafeTransition } from "@/lib/use-safe";

const motionListeners = new Set<() => void>();
const readMotion = () => { try { return localStorage.getItem(MOTION_KEY) !== "off"; } catch { return true; } };

/**
 * Pick a look, and whether it's for your account (every device you sign in on) or just this device.
 * The change shows at once; the account choice is saved for your other devices.
 */
export function LookPicker({ account: initialAccount, device: initialDevice }: { account: Look; device: Look | null }) {
  const t = useT();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [account, setAccount] = useState<Look>(initialAccount);
  const [device, setDevice] = useState<Look | null>(initialDevice);
  const [scope, setScope] = useState<"account" | "device">(device ? "device" : "account");
  const motion = useSyncExternalStore((f) => { motionListeners.add(f); return () => motionListeners.delete(f); }, readMotion, () => true);
  const current = scope === "device" ? device ?? account : account;

  const pick = (look: Look) => {
    if (scope === "device") {
      setDevice(look);
      setDeviceLook(look, account);
      return;
    }
    const before = account;
    setAccount(look);
    rememberAccountLook(look);
    setDeviceLook("account", look);
    start(async () => {
      const r = await saveLook(look);
      if (r.error) { toast(r.error, { tone: "error" }); setAccount(before); rememberAccountLook(before); paintLook(before); }
    });
  };
  const changeScope = (s: "account" | "device") => {
    setScope(s);
    if (s === "account") { setDevice(null); setDeviceLook("account", account); }
    else { setDevice(current); setDeviceLook(current, account); }
  };

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label={t("Look")} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {LOOKS.map((l) => {
          const on = current === l;
          return (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={pending && scope === "account"}
              onClick={() => pick(l)}
              className={cx("pressable overflow-hidden rounded-2xl text-left shadow-[0_0_0_1px_var(--border)]", on && "shadow-[0_0_0_2.5px_var(--accent)]")}
            >
              <span className="relative block h-20" style={{ ...(LOOK_PREVIEW[l] as CSSProperties), background: "linear-gradient(180deg, var(--sky-top), var(--sky-mid) 65%, var(--bg))" }}>
                <svg viewBox="0 0 160 80" className="absolute inset-0 size-full" aria-hidden preserveAspectRatio="xMidYMax slice">
                  <g transform="translate(108 4) scale(.55)"><LookEmblems only={l} /></g>
                  <path d="M0 58 C40 44 70 50 100 56 C130 62 150 50 160 54 V80 H0Z" fill="var(--hill-far)" />
                  <path d="M0 68 C40 60 80 66 120 68 C140 69 150 64 160 66 V80 H0Z" fill="var(--hill-near)" />
                </svg>
                {on ? <span className="absolute left-2 top-2 grid size-6 place-items-center rounded-full bg-accent text-accent-fg"><Check className="size-4" aria-hidden /></span> : null}
              </span>
              <span className="block bg-surface px-3 py-2">
                <span className="block text-[14px] font-semibold">{t(LOOK_META[l].name)}</span>
                <span className="block text-[12px] leading-snug text-fg-muted">{t(LOOK_META[l].blurb)}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div role="radiogroup" aria-label={t("Use this look on")} className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1 text-[13px] font-medium">
        {([["account", t("All my devices")], ["device", t("Only this device")]] as const).map(([s, label]) => (
          <button key={s} type="button" role="radio" aria-checked={scope === s} onClick={() => changeScope(s)} className={cx("rounded-xl px-3 py-2", scope === s ? "bg-surface text-fg shadow-sm" : "text-fg-muted")}>{label}</button>
        ))}
      </div>
      <p className="px-1 text-[12px] text-fg-muted">
        {scope === "account"
          ? t("Your look follows you to every phone and computer you sign in on. Your partner keeps their own.")
          : t("This phone or computer keeps its own look; your other devices keep your account's ({look}).", { look: t(LOOK_META[account].name) })}
      </p>
      <label className="flex min-h-10 items-center gap-2.5 px-1 text-sm">
        <input
          type="checkbox"
          className="size-5 accent-[var(--accent)]"
          checked={motion}
          onChange={(e) => { try { localStorage.setItem(MOTION_KEY, e.target.checked ? "on" : "off"); } catch {} motionListeners.forEach((f) => f()); lookChanged(); }}
        />
        {t("Gentle motion on this device (snow, petals, bubbles)")}
      </label>
    </div>
  );
}
