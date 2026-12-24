import { FALLBACK, POSES, type Frame, type Pose } from "@/components/fitness/figure-poses";

function FrameSvg({ pose, frame, label, className }: { pose: Pose; frame: Frame; label: string; className?: string }) {
  return (
    <svg viewBox="0 0 96 64" className={className} role="img" aria-label={label}>
      {pose.g ? <path d={pose.g} fill="none" stroke="var(--fg-muted)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity=".7" /> : null}
      <path d={frame.b} fill="none" stroke="var(--fg)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={frame.h[0]} cy={frame.h[1]} r="5" fill="var(--fg)" />
      {frame.l ? <path d={frame.l} fill="none" stroke="var(--fg)" strokeWidth="5" strokeLinecap="round" /> : null}
    </svg>
  );
}

/** One exercise as a line figure (the start of the movement). Follows the app's colours, so every look and dark mode. */
export function ExerciseFigure({ pose: key, label, className = "h-12 w-[72px]" }: { pose: string; label: string; className?: string }) {
  const pose = POSES[key] ?? FALLBACK;
  return <FrameSvg pose={pose} frame={pose} label={label} className={className} />;
}

/** Start → finish, where the pose has a finish; otherwise the one figure. */
export function ExerciseMotion({ pose: key, label, startLabel, endLabel }: { pose: string; label: string; startLabel: string; endLabel: string }) {
  const pose = POSES[key] ?? FALLBACK;
  if (!pose.end) return <div className="flex justify-center"><FrameSvg pose={pose} frame={pose} label={label} className="h-28 w-44" /></div>;
  return (
    <div className="flex items-center justify-center gap-1">
      <figure className="m-0 text-center">
        <FrameSvg pose={pose} frame={pose} label={`${label}: ${startLabel}`} className="h-24 w-36" />
        <figcaption className="text-[12px] text-fg-muted">{startLabel}</figcaption>
      </figure>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="shrink-0 text-fg"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      <figure className="m-0 text-center">
        <FrameSvg pose={pose} frame={pose.end} label={`${label}: ${endLabel}`} className="h-24 w-36" />
        <figcaption className="text-[12px] text-fg-muted">{endLabel}</figcaption>
      </figure>
    </div>
  );
}
