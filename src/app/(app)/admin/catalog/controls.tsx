"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { catalogReview, catalogStep, libraryStep, removeLibrary, setCatalogKey } from "./actions";
import { LIBRARY_SOURCES, SOURCE_NAME, type LibrarySource } from "@/modules/nutrition/library";
import { cx } from "@/components/ui";
import type { BuildKey } from "@/lib/ai/catalog-build";
import { useSafeTransition } from "@/lib/use-safe";
import { safely } from "@/lib/offline-safe";

const KEY_INFO: Record<BuildKey, { name: string; what: string; missing: string }> = {
  free: { name: "Free key", what: "GEMINI_BUILD_KEY on Google’s free tier: costs nothing, but Google’s daily limits spread the build over a few days (it pauses and tells you).", missing: "Add a free key as GEMINI_BUILD_KEY in Vercel to use this." },
  app: { name: "App key", what: "GEMINI_API_KEY, the app’s main key: done in one go, roughly ₹100 in all, shown under AI use as “catalog_build”.", missing: "GEMINI_API_KEY isn’t set." },
  own: { name: "My own key", what: "Your household’s own Gemini key from Settings → AI: done in one go, on your own Google bill, shown under AI use.", missing: "Add your own key in Settings → AI to use this." },
};

/** Runs the build step by step (each step is one short AI call) until everything is listed and checked. */
export function BuildButton({ total, label, keys, initialKey }: { total: number; label: string; keys: Record<BuildKey, boolean>; initialKey: BuildKey }) {
  const [source, setSource] = useState<BuildKey>(initialKey);
  const router = useRouter();
  const { toast } = useToast();
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const stop = useRef(false);
  async function run() {
    setRunning(true);
    stop.current = false;
    let fails = 0;
    while (!stop.current) {
      const r = await catalogStep(source).catch((e) => ({ error: String(e) } as { error: string; quota?: "minute" | "day" }));
      // Google's free tier: wait out a per-minute limit; stop for the day at the daily one.
      if ("quota" in r && r.quota === "day") { setLog((l) => ["⏸ Google's daily limit for this key is used up. Press the button again tomorrow, or pick another key above and carry on now: it picks up where it stopped.", ...l]); break; }
      if ("quota" in r && r.quota === "minute") {
        setLog((l) => ["⏳ Google's per-minute limit: waiting a minute…", ...l].slice(0, 30));
        for (let s = 0; s < 65 && !stop.current; s++) await new Promise((res) => setTimeout(res, 1000));
        continue;
      }
      if ("error" in r && r.error) {
        fails++;
        setLog((l) => [`⚠️ ${r.error}`, ...l].slice(0, 30));
        if (fails >= 3) { toast("Stopped after 3 errors in a row. Press Build to carry on.", { tone: "error" }); break; }
        await new Promise((res) => setTimeout(res, 3000));
        continue;
      }
      fails = 0;
      const ok = r as { phase?: string; note?: string };
      setLog((l) => [ok.note ?? "", ...l].slice(0, 30));
      if (ok.phase === "done") { toast("The food list is built."); break; }
      if (ok.phase === "list" || ok.phase === "detail") router.refresh();
    }
    setRunning(false);
    router.refresh();
  }
  const choose = async (k: BuildKey) => {
    const before = source;
    setSource(k);
    const r = await safely(() => setCatalogKey(k));
    if (r.error) { toast(r.error, { tone: "error" }); setSource(before); }
  };
  return (
    <div className="space-y-2">
      {/* Which key pays: switch any time (between steps too); the build carries on where it was. */}
      <div role="radiogroup" aria-label="Key for the build" className="grid gap-2 sm:grid-cols-3">
        {(["free", "app", "own"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={source === k}
            disabled={!keys[k] || running}
            onClick={() => choose(k)}
            className={cx("rounded-2xl p-3 text-left text-[13px] shadow-[0_0_0_1px_var(--border)] disabled:opacity-50", source === k ? "bg-accent-soft shadow-[0_0_0_2px_var(--accent)]" : "bg-surface")}
          >
            <span className="block text-[14px] font-semibold">{KEY_INFO[k].name}</span>
            <span className="mt-0.5 block text-fg-muted">{keys[k] ? KEY_INFO[k].what : KEY_INFO[k].missing}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={run} pending={running} disabled={running || !keys[source]}>{label}</Button>
        {running ? <Button variant="ghost" onClick={() => { stop.current = true; }}>Stop after this step</Button> : null}
      </div>
      <p className="text-[12px] text-fg-muted">Keep this page open while it runs; you can stop and carry on later, it picks up where it left off. About {total} foods. Only food names are sent, never anyone’s data. Packaged foods use real labels from Open Food Facts where they agree, with no AI.</p>
      {log.length ? <ol className="max-h-48 space-y-0.5 overflow-y-auto rounded-xl bg-surface-2 p-2 font-mono text-[12px]">{log.map((x, i) => <li key={i}>{x}</li>)}</ol> : null}
    </div>
  );
}

/** Approve (with optional fixes), reject or restore one item. */
export function ReviewRow({ id, per100, status }: { id: string; per100: { calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number } | null; status: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [v, setV] = useState({ calories: per100?.calories ?? 0, protein_g: per100?.protein_g ?? 0, carbs_g: per100?.carbs_g ?? 0, fat_g: per100?.fat_g ?? 0 });
  const go = (decision: "approve" | "reject" | "restore") => start(async () => { const r = await catalogReview({ id, decision, ...(decision === "approve" ? v : {}) }); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); if (!r.error) router.refresh(); });
  if (status !== "flagged") return <Button size="sm" variant="ghost" pending={pending} onClick={() => go(status === "rejected" ? "restore" : "reject")}>{status === "rejected" ? "Restore" : "Take out"}</Button>;
  return (
    <div className="flex flex-wrap items-end gap-1.5">
      {(["calories", "protein_g", "carbs_g", "fat_g"] as const).map((k) => (
        <label key={k} className="text-[12px] text-fg-muted">{k === "calories" ? "kcal" : k.replace("_g", "")}<Input type="number" step="0.1" value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} className="!h-8 w-20" /></label>
      ))}
      <Button size="sm" pending={pending} onClick={() => go("approve")}>Approve</Button>
      <Button size="sm" variant="ghost" pending={pending} onClick={() => go("reject")}>Reject</Button>
    </div>
  );
}

/** Imports from public food databases, each removable on its own. */
export function LibraryImport({ counts, offPage }: { counts: Record<LibrarySource, number>; offPage: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [running, setRunning] = useState<LibrarySource | null>(null);
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState<LibrarySource | null>(null);
  const stop = useRef(false);
  async function run(sources: LibrarySource[]) {
    stop.current = false;
    for (const source of sources) {
      setRunning(source);
      let page: number | null = source === "off" ? offPage : 1;
      let busy = 0;
      while (page && !stop.current) {
        const r: Awaited<ReturnType<typeof libraryStep>> = await libraryStep(source, page).catch((e) => ({ error: String(e) }));
        if (r.error) { toast(r.error, { tone: "error" }); setNote(r.error); break; }
        setNote(r.note ?? "");
        busy = r.busy ? busy + 1 : 0;
        if (busy >= 10) { setNote("Open Food Facts stayed busy. Press Import later: it carries on from here."); break; }
        page = r.next ?? null;
        // Open Food Facts allows about ten searches a minute.
        if (page && source === "off") await new Promise((res) => setTimeout(res, r.busy ? 45_000 : 6500));
      }
      if (stop.current) break;
    }
    setRunning(null);
    router.refresh();
  }
  return (
    <div className="space-y-2">
      <ul className="divide-y divide-border">
        {LIBRARY_SOURCES.map((s) => (
          <li key={s} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
            <span><b>{SOURCE_NAME[s]}</b> <span className="tabular-nums text-fg-muted">{counts[s].toLocaleString("en-IN")} foods</span></span>
            <span className="flex gap-1.5">
              <Button size="sm" variant="secondary" disabled={Boolean(running)} pending={running === s} onClick={() => run([s])} aria-label={`Import ${SOURCE_NAME[s]}`}>Import</Button>
              {counts[s] ? (
                <Button size="sm" variant={confirm === s ? "danger" : "ghost"} disabled={Boolean(running)} onClick={async () => { if (confirm !== s) return setConfirm(s); setConfirm(null); const r = await removeLibrary(s); toast(r.error ?? r.message ?? "Removed.", r.error ? { tone: "error" } : undefined); router.refresh(); }}>{confirm === s ? "Yes, remove" : "Remove"}</Button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => run([...LIBRARY_SOURCES])} disabled={Boolean(running)}>Import all</Button>
        {running ? <Button variant="ghost" onClick={() => { stop.current = true; }}>Stop after this step</Button> : null}
      </div>
      {note ? <p role="status" className="text-[12px] text-fg-muted">{note}</p> : null}
      <p className="text-[12px] text-fg-muted">Keep this page open. The first two take seconds; Open Food Facts takes half an hour or more, and carries on where it stopped. No AI and nobody’s data is involved.</p>
    </div>
  );
}
