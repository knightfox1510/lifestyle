"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { APK_VERSION_KEY as KEY } from "@/lib/app-version";

const DISMISS = "hearth:apk-dismissed";

/**
 * Inside the Android app: when a newer build is published, a small note with a link to download it.
 * The app passes its build number (?hearth_app=…) when it opens; nothing shows in a plain browser.
 */
export function AppUpdate() {
  const t = useT();
  const [latest, setLatest] = useState<{ versionCode: number; versionName: string; publishedAt?: string } | null>(null);
  useEffect(() => {
    try {
      const fromUrl = new URLSearchParams(location.search).get("hearth_app");
      if (fromUrl && /^\d+$/.test(fromUrl)) localStorage.setItem(KEY, fromUrl);
      const mine = Number(localStorage.getItem(KEY) ?? 0);
      if (!mine) return;
      fetch("/api/app/latest").then((r) => r.json()).then((j: { versionCode: number | null; versionName: string; publishedAt?: string }) => {
        if (j.versionCode && j.versionCode > mine && localStorage.getItem(DISMISS) !== String(j.versionCode)) setLatest({ versionCode: j.versionCode, versionName: j.versionName, publishedAt: j.publishedAt });
      }).catch(() => {});
    } catch {}
  }, []);
  if (!latest) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+92px)] z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-[14px] text-cream shadow-lg [animation:toast-in_.25s_ease-out]">
      <span className="flex-1">{t("A new version of the Android app is out ({v}).", { v: [latest.versionName, latest.publishedAt ? new Date(latest.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : null].filter(Boolean).join(", ") })}</span>
      <Link href="/download" className="shrink-0 rounded-full bg-yellow px-3 py-1.5 text-[13px] font-semibold text-ink">{t("Update")}</Link>
      <button type="button" aria-label={t("Not now")} onClick={() => { try { localStorage.setItem(DISMISS, String(latest.versionCode)); } catch {} setLatest(null); }} className="grid size-7 place-items-center rounded-full opacity-70"><X className="size-4" aria-hidden /></button>
    </div>
  );
}
