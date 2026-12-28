"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/sheet";
import { Button, cx } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { THREE_D } from "@/modules/fitness/three-d";
import type { ExercisePlayer, Sex } from "@/vendor/talktofit-player";

const KEY = "hearth:3d-body";

/** The moving 3D body for one exercise. The player and its files are only fetched when this is opened. */
export function Exercise3DPlayer({ id, name }: { id: string; name: string }) {
  const t = useT();
  const [clip, shares, mistakes] = THREE_D[id];
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ExercisePlayer | null>(null);
  const [sex, setSex] = useState<Sex>(() => (typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "female" ? "female" : "male"));
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [mistake, setMistake] = useState<string | null>(null);

  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const { ExercisePlayer } = await import("@/vendor/talktofit-player");
        if (gone || !canvas.current) return;
        player.current ??= new ExercisePlayer(canvas.current, { data: "/exercise3d" });
        await player.current.load(clip, sex, shares);
        if (!gone) setState("ready");
      } catch {
        if (!gone) setState("error");
      }
    })();
    return () => { gone = true; };
  }, [clip, sex, shares]);
  useEffect(() => () => { player.current?.dispose(); player.current = null; }, []);

  const show = (next: string | null) => {
    setMistake(next);
    const m = mistakes.find(([key]) => key === next);
    player.current?.compare(m ? { id: m[0], region: m[1] } : null);
  };
  const chip = (on: boolean) => cx("rounded-full px-3 py-1.5 text-[13px]", on ? "bg-fg font-semibold text-bg" : "bg-surface-2");
  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl bg-surface-2">
        <canvas ref={canvas} className="block h-[46vh] w-full touch-none" role="img" aria-label={t("3D demonstration: {x}", { x: name })} />
        {state !== "ready" ? <p className="absolute inset-0 grid place-items-center text-[13px] text-fg-muted">{state === "loading" ? t("Loading…") : t("This phone couldn't show the 3D model.")}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={chip(false)} onClick={() => { const p = player.current; if (!p) return; if (playing) p.pause(); else p.play(); setPlaying(!playing); }}>{playing ? t("Pause") : t("Play")}</button>
        <button type="button" className={chip(slow)} aria-pressed={slow} onClick={() => { if (player.current) player.current.speed = slow ? 1 : 0.4; setSlow(!slow); }}>{t("Slow")}</button>
        <button type="button" className={chip(false)} onClick={() => { const next = sex === "male" ? "female" : "male"; localStorage.setItem(KEY, next); setState("loading"); setMistake(null); setSex(next); }}>{sex === "male" ? t("Female body") : t("Male body")}</button>
      </div>
      {mistakes.length ? (
        <div className="space-y-1.5">
          <p className="text-[12px] font-semibold text-fg-muted">{t("Common mistakes (tap to see)")}</p>
          <div className="flex flex-wrap gap-2">
            {mistakes.map(([key, , label]) => <button key={key} type="button" className={chip(mistake === key)} aria-pressed={mistake === key} onClick={() => show(mistake === key ? null : key)}>{label}</button>)}
          </div>
        </div>
      ) : null}
      <p className="text-[11.5px] text-fg-muted">
        {t("Computer-made movements: a guide, not coaching. Drag to turn.")} <a className="underline" href="/exercise3d/LICENSE.txt" target="_blank">TalktoFit (MIT)</a> · <a className="underline" href="/exercise3d/gym3d-LICENSE.txt" target="_blank">gym3d (MIT)</a>
      </p>
    </div>
  );
}

/** A "3D" button that opens the demonstration, where there is one for this exercise. */
export function Show3D({ id, name, wide = false }: { id: string; name: string; wide?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!THREE_D[id]) return null;
  return (
    <>
      {wide
        ? <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>{t("Show in 3D")}</Button>
        : <button type="button" onClick={() => setOpen(true)} aria-label={t("Show {x} in 3D", { x: name })} className="shrink-0 rounded-full bg-surface-2 px-2.5 py-1 text-[12px] font-semibold text-accent">3D</button>}
      {open ? <Sheet open onClose={() => setOpen(false)} title={name}><Exercise3DPlayer id={id} name={name} /></Sheet> : null}
    </>
  );
}
