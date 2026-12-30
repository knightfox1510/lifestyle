"use client";

import { useMemo, useState } from "react";
import { Body3D } from "@/components/body/body-3d";
import { useBodyColors, useFigure } from "@/components/body/body-map";
import { SessionFigures } from "@/components/body/session-figures";
import { MUSCLES, MUSCLE_LABEL, type Muscle } from "@/modules/body/muscles";
import { useT } from "@/lib/i18n/client";
import { cx } from "@/components/ui";

/**
 * The day's muscles on the 3D figure: main ones green, helpers lilac. The drawn front and back figures show while it
 * loads, and stay where 3D isn't available.
 */
export function SessionBody({ main, help, sex, labels }: { main: Muscle[]; help: Muscle[]; sex?: "female" | "male" | "other" | null; labels: { front: string; back: string; aria: string } }) {
  const t = useT();
  const colors = useBodyColors();
  const figure = useFigure(sex);
  const [ready, setReady] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<Muscle | null>(null);
  // The 3D view colours by "sets a week": these two values land on its green and lilac.
  const key = `${main.join()}|${help.join()}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the arrays are new each render; their contents aren't
  const shade = useMemo(() => Object.fromEntries(MUSCLES.map((m) => [m, main.includes(m) ? 12 : help.includes(m) ? 5 : 0])) as Record<Muscle, number>, [key]);
  return (
    <div>
      <div className="relative h-[300px]">
        {ready !== true ? <div className="absolute inset-0 flex items-center justify-center"><SessionFigures main={main} help={help} labels={labels} /></div> : null}
        {ready !== false && colors ? (
          <div role={ready ? "img" : undefined} aria-label={ready ? labels.aria : undefined} className={cx("absolute inset-0 transition-opacity duration-500", ready ? "opacity-100" : "opacity-0")}>
            <Body3D key={figure} figure={figure} perWeek={shade} selected={picked} onPick={(m) => setPicked((s) => (s === m ? null : m))} turn={0} colors={colors} onReady={setReady} />
          </div>
        ) : null}
      </div>
      {ready ? <p className="min-h-[1.5em] text-center text-[12px] text-fg-muted" aria-live="polite">{picked ? `${t(MUSCLE_LABEL[picked])} · ${main.includes(picked) ? t("Main work") : help.includes(picked) ? t("Helps") : t("Not today")}` : t("Drag to spin · tap a muscle")}</p> : null}
    </div>
  );
}
