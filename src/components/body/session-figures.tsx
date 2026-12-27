import { BACK, FRONT, HEAD, outline } from "@/components/body/anatomy";
import type { Muscle } from "@/modules/body/muscles";

const BODY = outline();

/** Front and back, today's main muscles in green and the helpers in lilac (the drawn figure from the body map). */
export function SessionFigures({ main, help, labels }: { main: Muscle[]; help: Muscle[]; labels: { front: string; back: string; aria: string } }) {
  const fill = (m: Muscle) => (main.includes(m) ? "var(--green)" : help.includes(m) ? "color-mix(in oklab, var(--lilac) 70%, var(--bm-muscle))" : "var(--bm-muscle)");
  const one = (shapes: [Muscle, string][], label: string) => (
    <figure className="m-0 flex flex-col items-center gap-1">
      <svg viewBox="0 0 200 400" className="h-[220px] w-auto" aria-hidden>
        <path d={BODY} fill="var(--bm-skin)" stroke="var(--bm-line)" strokeWidth="2.2" strokeLinejoin="round" />
        <path d={HEAD} fill="var(--bm-skin)" stroke="var(--bm-line)" strokeWidth="2.2" />
        {[1, -1].map((side) => (
          <g key={side} transform={side < 0 ? "translate(200 0) scale(-1 1)" : undefined}>
            {shapes.map(([m, d]) => <path key={m} d={d} fill={fill(m)} stroke="var(--bm-line)" strokeWidth="1.3" strokeLinejoin="round" />)}
          </g>
        ))}
      </svg>
      <figcaption className="text-[12px] text-fg-muted">{label}</figcaption>
    </figure>
  );
  return (
    <div role="img" aria-label={labels.aria} className="flex justify-center gap-6">
      {one(FRONT, labels.front)}
      {one(BACK, labels.back)}
    </div>
  );
}
