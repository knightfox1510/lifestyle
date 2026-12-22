"use client";

import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";
import { THEME_COOKIE, isTheme, type Theme } from "@/lib/theme";

const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const read = (): Theme => { const v = document.documentElement.dataset.theme; return isTheme(v) ? v : "system"; };

function setTheme(t: Theme) {
  const el = document.documentElement;
  if (t === "system") delete el.dataset.theme; else el.dataset.theme = t;
  document.cookie = `${THEME_COOKIE}=${t}; path=/; max-age=${60 * 60 * 24 * 400}; samesite=lax`;
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#14120f" : "#f3eee3"));
  listeners.forEach((f) => f());
  window.dispatchEvent(new Event("hearth-theme"));
}

const NEXT: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };

/** One round button for the top bar: tap to go System → Light → Dark. */
export function ThemeButton() {
  const t = useT();
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  const name = theme === "light" ? t("Light") : theme === "dark" ? t("Dark") : t("Same as phone");
  return (
    <button type="button" onClick={() => setTheme(NEXT[theme])} aria-label={`${t("Theme")}: ${name}`} title={`${t("Theme")}: ${name}`} className="pressable grid size-10 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-fg-muted hover:text-fg">
      <Icon className="size-[18px]" aria-hidden />
    </button>
  );
}

/** The three choices side by side, for Settings. */
export function ThemeChoice() {
  const t = useT();
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);
  const opts: [Theme, string, typeof Sun][] = [["system", t("Same as phone"), Monitor], ["light", t("Light"), Sun], ["dark", t("Dark"), Moon]];
  return (
    <div role="radiogroup" aria-label={t("Theme")} className="grid grid-cols-3 gap-2">
      {opts.map(([v, label, Icon]) => (
        <button key={v} type="button" role="radio" aria-checked={theme === v} onClick={() => setTheme(v)} className={cx("pressable flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-[13px] font-medium", theme === v ? "bg-ink text-cream" : "bg-surface-2 text-fg")}>
          <Icon className="size-5" aria-hidden />{label}
        </button>
      ))}
    </div>
  );
}
