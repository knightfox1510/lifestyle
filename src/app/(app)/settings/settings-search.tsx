"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { findSettings, type SettingEntry } from "@/modules/settings-index";

/** "Find a setting": type a word (dark, hindi, alarm, delete…) and jump straight to where it is. */
export function SettingsSearch({ entries }: { entries: SettingEntry[] }) {
  const t = useT();
  const [q, setQ] = useState("");
  const shown = useMemo(() => entries.map((e) => ({ ...e, shown: t(e.title) })), [entries, t]);
  const hits = findSettings(q, shown);
  return (
    <div className="space-y-2">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" aria-hidden />
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`${t("Find a setting")}…`} aria-label={t("Find a setting")} className="pl-9" />
      </label>
      {q.trim() ? (
        hits.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-[20px] bg-surface shadow-[0_0_0_1px_var(--border)]" aria-label={t("Settings found")}>
            {hits.map((h) => (
              <li key={h.title + h.href}>
                <Link href={h.href} className="block px-4 py-3 hover:bg-surface-2/50">
                  <span className="block text-[15px] font-medium">{t(h.title)}</span>
                  <span className="block text-[13px] text-fg-muted">{t(h.hint)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-1 text-sm text-fg-muted">{t("No setting matches. Try another word.")}</p>
        )
      ) : null}
    </div>
  );
}
