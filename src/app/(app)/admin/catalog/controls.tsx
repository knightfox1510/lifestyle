"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { catalogReview, catalogStep } from "./actions";

/** Runs the build step by step (each step is one short AI call) until everything is listed and checked. */
export function BuildButton({ total, label }: { total: number; label: string }) {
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
      const r = await catalogStep().catch((e) => ({ error: String(e) } as { error: string }));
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
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button onClick={run} pending={running} disabled={running}>{label}</Button>
        {running ? <Button variant="ghost" onClick={() => { stop.current = true; }}>Stop after this step</Button> : null}
      </div>
      <p className="text-[12px] text-fg-muted">Keep this page open while it runs. You can stop and carry on later: it picks up where it left off. About {total} foods; roughly ₹300–500 on your Gemini key in all (see AI use &amp; cost).</p>
      {log.length ? <ol className="max-h-48 space-y-0.5 overflow-y-auto rounded-xl bg-surface-2 p-2 font-mono text-[11px]">{log.map((x, i) => <li key={i}>{x}</li>)}</ol> : null}
    </div>
  );
}

/** Approve (with optional fixes), reject or restore one item. */
export function ReviewRow({ id, per100, status }: { id: string; per100: { calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number } | null; status: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [v, setV] = useState({ calories: per100?.calories ?? 0, protein_g: per100?.protein_g ?? 0, carbs_g: per100?.carbs_g ?? 0, fat_g: per100?.fat_g ?? 0 });
  const go = (decision: "approve" | "reject" | "restore") => start(async () => { const r = await catalogReview({ id, decision, ...(decision === "approve" ? v : {}) }); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); if (!r.error) router.refresh(); });
  if (status !== "flagged") return <Button size="sm" variant="ghost" pending={pending} onClick={() => go(status === "rejected" ? "restore" : "reject")}>{status === "rejected" ? "Restore" : "Take out"}</Button>;
  return (
    <div className="flex flex-wrap items-end gap-1.5">
      {(["calories", "protein_g", "carbs_g", "fat_g"] as const).map((k) => (
        <label key={k} className="text-[11px] text-fg-muted">{k === "calories" ? "kcal" : k.replace("_g", "")}<Input type="number" step="0.1" value={v[k]} onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })} className="!h-8 w-20" /></label>
      ))}
      <Button size="sm" pending={pending} onClick={() => go("approve")}>Approve</Button>
      <Button size="sm" variant="ghost" pending={pending} onClick={() => go("reject")}>Reject</Button>
    </div>
  );
}
