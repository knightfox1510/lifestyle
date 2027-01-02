"use client";

import { useSyncExternalStore } from "react";
import { Card, buttonClass } from "@/components/ui";
import { APK_VERSION_KEY, versionName } from "@/lib/app-version";
import type { AppRelease } from "@/lib/app-release";

const subscribe = () => () => {};
// The Android app passes its build number when it opens; a plain browser has none.
const installedCode = () => { try { return Number(localStorage.getItem(APK_VERSION_KEY) ?? 0); } catch { return 0; } };

/** Which Android app this phone has, and the latest one: version, when it came out, size and what changed. */
export function AppVersion({ latest, released }: { latest: AppRelease | null; /** When the latest came out, in your time zone. */ released: string | null }) {
  const mine = useSyncExternalStore(subscribe, installedCode, () => 0);
  const newer = Boolean(latest && mine && latest.versionCode > mine);
  const rows: [string, string][] = [];
  if (mine) rows.push(["On this phone", `${versionName(mine)} (${mine})`]);
  if (latest) {
    rows.push(["Latest", `${latest.versionName} (${latest.versionCode})`]);
    if (released) rows.push(["Released", released]);
    if (latest.size) rows.push(["Size", `${(latest.size / 1048576).toFixed(1)} MB`]);
    if (latest.notes) rows.push(["What's new", latest.notes.replace(/\s*\(#\d+\)$/, "")]);
  }
  if (!rows.length) return null;
  return (
    <Card className="space-y-2">
      <h2 className="font-semibold">Android app version</h2>
      <dl className="divide-y divide-border text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-1.5">
            <dt className="shrink-0 text-fg-muted">{k}</dt>
            <dd className="text-right">{v}</dd>
          </div>
        ))}
      </dl>
      {mine && latest ? <p className="text-sm font-medium">{newer ? "A newer version is out." : "You're up to date."}</p> : null}
      {latest && (newer || !mine) ? <a href={latest.url} download className={buttonClass("secondary", "sm")}>Download {latest.versionName}</a> : null}
    </Card>
  );
}
