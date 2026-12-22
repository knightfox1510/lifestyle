"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Megaphone, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";

const KEY = "hearth:announcement:seen";
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const read = () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } };

/** The latest announcement from the app's admins, until you close it (per device). */
export function AnnouncementBanner({ a }: { a: { id: string; title: string; body: string | null; url: string | null } }) {
  const t = useT();
  const seen = useSyncExternalStore(subscribe, read, () => a.id);
  if (seen === a.id) return null;
  const close = () => { try { localStorage.setItem(KEY, a.id); } catch {} listeners.forEach((f) => f()); };
  return (
    <div role="status" className="mx-auto mb-3 flex max-w-2xl items-start gap-3 rounded-2xl bg-lilac px-4 py-3 text-ink">
      <Megaphone className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-[14px]">
        <p className="font-semibold">{a.title}</p>
        {a.body ? <p className="opacity-85">{a.body}</p> : null}
        {a.url ? <Link href={a.url} onClick={close} className="mt-1 inline-block font-semibold underline">{t("Take a look")}</Link> : null}
      </div>
      <button type="button" onClick={close} aria-label={t("Close")} className="grid size-7 shrink-0 place-items-center rounded-full"><X className="size-4" aria-hidden /></button>
    </div>
  );
}
