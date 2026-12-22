import type { Plant } from "@/modules/engagement/together";

const TONES = ["var(--orange)", "var(--lilac)", "var(--blue)", "var(--yellow)"];

function PlantShape({ p, x, tone }: { p: Plant; x: number; tone: string }) {
  const leaf = p.wilting ? "color-mix(in oklab, var(--green) 45%, #a07a4a)" : "var(--green)";
  const leafLight = p.wilting ? "color-mix(in oklab, var(--hill-far) 50%, #b89366)" : "var(--hill-far)";
  const g = p.growth;
  const ground = 140;
  let body;
  if (p.stage === "seed") {
    body = (<><ellipse cx={x} cy={ground} rx="14" ry="5" fill="#8a6a4a" opacity=".6" /><ellipse cx={x} cy={ground - 3} rx="4" ry="3" fill="#6b4f33" /></>);
  } else if (p.stage === "sprout") {
    body = (<><path d={`M${x} ${ground} v-26`} stroke={leaf} strokeWidth="3" strokeLinecap="round" /><ellipse cx={x - 8} cy={ground - 24} rx="9" ry="5" fill={leaf} transform={`rotate(-25 ${x - 8} ${ground - 24})`} /><ellipse cx={x + 8} cy={ground - 28} rx="9" ry="5" fill={leafLight} transform={`rotate(25 ${x + 8} ${ground - 28})`} /></>);
  } else if (p.stage === "bush") {
    const r = 16 + 10 * g;
    body = (<><path d={`M${x} ${ground} v-${18 + 10 * g}`} stroke="#7a5a3a" strokeWidth="4" strokeLinecap="round" />{[[-r * 0.7, -r * 1.2, r * 0.75], [r * 0.7, -r * 1.25, r * 0.75], [0, -r * 1.7, r * 0.85], [0, -r * 0.9, r * 0.7]].map(([dx, dy, rr], i) => <circle key={i} cx={x + dx} cy={ground + dy} r={rr} fill={i % 2 ? leafLight : leaf} />)}</>);
  } else {
    const h = 40 + 40 * g, r = 26 + 18 * g;
    body = (<><path d={`M${x} ${ground} L${x - 4} ${ground - h} M${x} ${ground - h * 0.6} l14 -14`} stroke="#7a5a3a" strokeWidth={6 + 3 * g} strokeLinecap="round" />{[[-r * 0.65, -h - 4, r * 0.75], [r * 0.6, -h, r * 0.7], [0, -h - r * 0.55, r * 0.85], [-r * 0.2, -h + r * 0.3, r * 0.6]].map(([dx, dy, rr], i) => <circle key={i} cx={x + dx} cy={ground + dy} r={rr} fill={i % 2 ? leafLight : leaf} />)}{!p.wilting ? [[-r * 0.5, -h - 6], [r * 0.4, -h - r * 0.4], [r * 0.2, -h + 6]].map(([dx, dy], i) => <circle key={`f${i}`} cx={x + dx} cy={ground + dy} r="3.5" fill={tone} />) : null}</>);
  }
  return (
    <g transform={`translate(${x} ${ground}) scale(1.45) translate(${-x} ${-ground})`}>
      <g style={{ transformOrigin: `${x}px ${ground}px`, transform: p.wilting ? "rotate(7deg)" : undefined }} className={p.wilting ? undefined : "[animation:sway_6s_ease-in-out_infinite]"}>
        {body}
      </g>
    </g>
  );
}

/**
 * The household garden: a plant for each of you, grown from the days you logged this year,
 * flowers for the last fortnight, a gentle droop after quiet days, and butterflies for days you
 * both logged. Only dates are used, as for the streak.
 */
export function Garden({ plants, flutter }: { plants: Plant[]; flutter: number }) {
  const n = plants.length;
  const xs = n === 1 ? [180] : n === 2 ? [100, 260] : plants.map((_, i) => 50 + (i * 260) / Math.max(1, n - 1));
  return (
    <figure className="overflow-hidden rounded-[22px] shadow-[0_0_0_1px_var(--border)]">
      <svg viewBox="0 0 360 190" className="block h-auto w-full" role="img" aria-label={plants.map((p) => `${p.name}: ${p.daysThisYear} days this year${p.wilting ? ", needs a little water" : ""}`).join(". ")}>
        <defs>
          <linearGradient id="garden-sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--sky-top)" /><stop offset="1" stopColor="var(--sky-mid)" /></linearGradient>
        </defs>
        <rect width="360" height="190" fill="url(#garden-sky)" />
        <circle cx="318" cy="34" r="15" fill="var(--sky-sun)" className="[animation:glow_5s_ease-in-out_infinite]" />
        <path d="M0 128 C80 112 150 120 230 126 C290 130 330 118 360 122 L360 190 L0 190Z" fill="var(--hill-far)" />
        <path d="M0 140 C90 134 200 146 360 138 L360 190 L0 190Z" fill="var(--hill-near)" />
        {plants.map((p, i) => <PlantShape key={p.name + i} p={p} x={xs[i]} tone={TONES[i % TONES.length]} />)}
        {plants.map((p, i) => (
          <g key={`b${i}`}>
            {p.blooms.map((on, k) => {
              const fx = xs[i] - 52 + k * 8, fy = 160 + (k % 2) * 6;
              return on ? (
                <g key={k} className="[animation:pop_.5s_ease-out_both]" style={{ animationDelay: `${k * 40}ms`, transformOrigin: `${fx}px ${fy}px` }}>
                  <path d={`M${fx} ${fy + 8} v-8`} stroke="var(--green)" strokeWidth="1.5" />
                  {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={fx + 2.6 * Math.cos((a * Math.PI) / 180)} cy={fy + 2.6 * Math.sin((a * Math.PI) / 180)} r="2" fill={TONES[i % TONES.length]} />)}
                  <circle cx={fx} cy={fy} r="1.4" fill="var(--yellow)" />
                </g>
              ) : (
                <circle key={k} cx={fx} cy={fy + 3} r="1.6" fill="var(--green)" opacity=".45" />
              );
            })}
            <text x={xs[i]} y="184" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--fg)">{p.name}</text>
          </g>
        ))}
        {Array.from({ length: Math.min(7, flutter) }, (_, k) => {
          const bx = 140 + ((k * 47) % 90), by = 50 + ((k * 31) % 50);
          return (
            <g key={k} className="[animation:flutter_3.4s_ease-in-out_infinite]" style={{ animationDelay: `${-k * 0.6}s` }}>
              <g style={{ transformOrigin: `${bx}px ${by}px` }} className="[animation:flap_.35s_ease-in-out_infinite]">
                <path d={`M${bx} ${by} l-7 -6 l-2 8 z M${bx} ${by} l7 -6 l2 8 z`} fill={k % 2 ? "var(--lilac)" : "var(--orange)"} />
              </g>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
