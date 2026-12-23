import type { Festival } from "@/modules/today/festival";

/*
 * Festival layers for the Today sky. Three parts, because the sky's main drawing is anchored to the
 * bottom and cropped at the top on wide screens:
 *   FestiveTop    – lights or lanterns along the top edge (its own drawing, always fully visible)
 *   FestiveAir    – snow or fireworks over the whole header
 *   FestiveGround – houses, a tree or diyas on the hills (inside the sky's own SVG, 390×236)
 */

const BULBS = ["var(--orange)", "var(--yellow)", "var(--green)", "var(--blue)", "var(--lilac)"];

/** A string of lights sagging between hooks, with bulbs along it. */
function garland(y0: number, sag: number, n: number, width = 390, spans = 3) {
  const pts: { x: number; y: number }[] = [];
  const w = width / spans;
  for (let i = 0; i <= n; i++) {
    const x = (width * i) / n;
    const k = (x % w) / w;
    pts.push({ x, y: y0 + sag * 4 * k * (1 - k) });
  }
  const path = Array.from({ length: spans }, (_, s) => `M${s * w} ${y0} Q${s * w + w / 2} ${y0 + sag * 2} ${(s + 1) * w} ${y0}`).join(" ");
  return { path, pts };
}

/** Phones get the 390-wide drawing; wide screens a longer one, so bulbs and lanterns stay small. */
export function FestiveTop({ festival }: { festival: Festival }) {
  return (
    <>
      <TopArt festival={festival} width={390} className="md:hidden" />
      <TopArt festival={festival} width={980} className="hidden md:block" />
    </>
  );
}

function TopArt({ festival, width, className }: { festival: Festival; width: number; className: string }) {
  const k = width / 390;
  if (festival === "christmas") {
    const { path, pts } = garland(4, 14, Math.round(26 * k), width, Math.round(3 * k));
    return (
      <svg aria-hidden viewBox={`0 0 ${width} 40`} className={`pointer-events-none absolute inset-x-0 top-0 w-full ${className}`}>
        <path d={path} fill="none" stroke="var(--fg)" strokeOpacity=".35" strokeWidth="1" />
        {pts.slice(1, -1).map((p, i) => (
          <g key={i} className="[animation:glow_2.2s_ease-in-out_infinite]" style={{ animationDelay: `${(i % 5) * 0.4}s` }}>
            <circle cx={p.x} cy={p.y + 3.5} r="5" fill={BULBS[i % 5]} opacity=".25" />
            <ellipse cx={p.x} cy={p.y + 3.5} rx="2.1" ry="2.8" fill={BULBS[i % 5]} />
          </g>
        ))}
      </svg>
    );
  }
  // Diwali: a toran of marigolds with akash kandils (paper lanterns) hanging from it.
  const { path, pts } = garland(2, 8, Math.round(30 * k), width, Math.round(3 * k));
  const lanterns = (width > 400 ? [[300, 30], [420, 44], [560, 28], [700, 42], [830, 32], [940, 46]] : [[52, 34], [150, 44], [262, 30], [352, 40]]) as readonly (readonly [number, number])[];
  return (
    <svg aria-hidden viewBox={`0 0 ${width} 96`} className={`pointer-events-none absolute inset-x-0 top-0 w-full ${className}`}>
      <path d={path} fill="none" stroke="#c9651b" strokeOpacity=".6" strokeWidth="1" />
      {pts.slice(1, -1).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y + 2} r="2.6" fill={i % 3 === 0 ? "#e8711a" : "#f4b41a"} />
      ))}
      {lanterns.map(([x, len], i) => (
        <g key={x} style={{ transformOrigin: `${x}px 4px`, animation: `sway ${3 + i * 0.4}s ease-in-out infinite`, animationDelay: `${-i * 0.7}s` }}>
          <line x1={x} y1={4} x2={x} y2={len} stroke="var(--fg)" strokeOpacity=".4" strokeWidth=".8" />
          <circle cx={x} cy={len + 10} r="16" fill="#ffb347" opacity=".22" className="[animation:glow_3s_ease-in-out_infinite]" />
          <path d={`M${x} ${len} l9 9 l-9 9 l-9 -9z`} fill={i % 2 ? "#e0473a" : "#f08a24"} />
          <path d={`M${x - 9} ${len + 9} h18`} stroke="#ffd36b" strokeWidth="1.2" />
          <path d={`M${x} ${len + 3} l5 6 l-5 6 l-5 -6z`} fill="#ffd36b" opacity=".85" />
          {[-5, 0, 5].map((dx) => (
            <line key={dx} x1={x + dx} y1={len + 16} x2={x + dx} y2={len + 26} stroke={i % 2 ? "#e0473a" : "#f08a24"} strokeWidth="1.2" />
          ))}
        </g>
      ))}
    </svg>
  );
}

/** Snowflakes or firework bursts over the header. Positions are fixed so the page renders the same every time. */
export function FestiveAir({ festival }: { festival: Festival }) {
  if (festival === "christmas") {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 28 }, (_, i) => {
          const left = (i * 37) % 100;
          const size = 2 + (i % 3);
          const dur = 7 + (i % 5) * 1.6;
          return (
            <span
              key={i}
              className="absolute -top-2 block rounded-full bg-white"
              style={{ left: `${left}%`, width: size, height: size, opacity: 0.55 + (i % 4) * 0.1, animation: `snow-fall ${dur}s linear infinite`, animationDelay: `${-((i * 1.3) % dur)}s`, boxShadow: "0 0 4px rgba(255,255,255,.7)" }}
            />
          );
        })}
      </div>
    );
  }
  const bursts = [[14, 22, "#ffd36b"], [46, 10, "#ff7aa8"], [72, 26, "#7fe0c3"], [88, 8, "#ffb347"], [30, 6, "#b9a4ff"]] as const;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {bursts.map(([x, y, c], i) => (
        <svg key={i} viewBox="-30 -30 60 60" className="absolute size-[72px]" style={{ left: `${x}%`, top: `${y}%`, animation: `firework 3.2s ease-out infinite`, animationDelay: `${i * 0.75}s`, opacity: 0 }}>
          {Array.from({ length: 12 }, (_, k) => {
            const a = (k / 12) * Math.PI * 2;
            return <line key={k} x1={Math.cos(a) * 8} y1={Math.sin(a) * 8} x2={Math.cos(a) * 24} y2={Math.sin(a) * 24} stroke={c} strokeWidth="2" strokeLinecap="round" />;
          })}
          {Array.from({ length: 12 }, (_, k) => {
            const a = ((k + 0.5) / 12) * Math.PI * 2;
            return <circle key={k} cx={Math.cos(a) * 18} cy={Math.sin(a) * 18} r="1.4" fill={c} />;
          })}
        </svg>
      ))}
    </div>
  );
}

/** A little house: walls, roof and two lit windows. */
function House({ x, y, w, h, festival, i }: { x: number; y: number; w: number; h: number; festival: Festival; i: number }) {
  const roof = `M${x - 2} ${y - h} L${x + w / 2} ${y - h - w * 0.45} L${x + w + 2} ${y - h}Z`;
  return (
    <g>
      <rect x={x} y={y - h} width={w} height={h + 6} fill="var(--fg)" opacity=".78" />
      <path d={roof} fill="var(--fg)" opacity=".86" />
      {festival === "christmas" ? <path d={`M${x - 2} ${y - h} L${x + w / 2} ${y - h - w * 0.45} L${x + w + 2} ${y - h}`} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" opacity=".95" /> : null}
      <rect x={x + w * 0.2} y={y - h * 0.7} width={w * 0.22} height={h * 0.3} fill="#ffd36b" className="[animation:glow_3s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.6}s` }} />
      <rect x={x + w * 0.58} y={y - h * 0.7} width={w * 0.22} height={h * 0.3} fill="#ffc04a" />
      {festival === "diwali"
        ? Array.from({ length: 5 }, (_, k) => <circle key={k} cx={x + (w * (k + 0.5)) / 5} cy={y - h + 1.5} r="1.1" fill={BULBS[(k + i) % 5]} className="[animation:glow_1.6s_ease-in-out_infinite]" style={{ animationDelay: `${k * 0.3}s` }} />)
        : null}
    </g>
  );
}

/** "far": houses on the far hill (drawn between the two hills). "near": snow, the tree or diyas (drawn last). */
export function FestiveGround({ festival, layer }: { festival: Festival; layer: "far" | "near" }) {
  return (
    <>
      <g className="md:hidden"><Ground festival={festival} layer={layer} wide={false} /></g>
      <g className="hidden md:inline"><Ground festival={festival} layer={layer} wide /></g>
    </>
  );
}

/*
 * On wide screens the sky drawing is shown about 2–2.5× larger and only its lower part is visible,
 * with the date over the left half. So there the village and lights are drawn at half size, on the right.
 */
function Ground({ festival, layer, wide }: { festival: Festival; layer: "far" | "near"; wide: boolean }) {
  // Houses sit on the far hill (its top runs roughly y = 160–185 between x = 20 and 190; 176–200 beyond).
  const houses = (wide
    ? [[214, 192, 8, 6], [226, 194, 10, 7.5], [240, 195, 7.5, 5.5], [252, 195, 9, 6.5], [292, 187, 8, 6], [306, 183, 10, 7.5], [322, 180, 8, 6]]
    : [[22, 176, 16, 12], [44, 168, 20, 15], [70, 165, 15, 11], [92, 166, 18, 13], [122, 170, 16, 12], [148, 176, 19, 14]]) as readonly (readonly [number, number, number, number])[];
  const s = wide ? 0.5 : 1;
  const tree: [number, number] = wide ? [356, 202] : [262, 214];
  const diyas = (wide
    ? [[236, 216], [248, 217], [260, 218], [272, 218], [284, 218], [296, 217], [308, 216], [320, 213], [332, 210], [344, 207], [356, 205], [368, 204]]
    : [[196, 214], [222, 215], [248, 216], [274, 214], [300, 210], [326, 205], [352, 203]]) as readonly (readonly [number, number])[];
  if (layer === "far") {
    return (
      <g>
        {festival === "christmas" ? <path d="M0 190 C70 150 130 160 200 182 C260 200 320 160 390 176" fill="none" stroke="#fff" strokeWidth="4" opacity=".85" vectorEffect="non-scaling-stroke" /> : null}
        {houses.map(([x, y, w, h], i) => <House key={i} x={x} y={y} w={w} h={h} festival={festival} i={i} />)}
      </g>
    );
  }
  return (
    <g>
      {festival === "christmas" ? <path d="M0 214 C80 184 150 204 230 214 C300 222 350 196 390 204" fill="none" stroke="#fff" strokeWidth="4" opacity=".9" vectorEffect="non-scaling-stroke" /> : null}
      {festival === "christmas" ? (
        // The tree on the near hill, with a star and twinkling lights.
        <g transform={`translate(${tree[0]} ${tree[1]}) scale(${s}) translate(-262 -214)`}>
          <path d="M248 214 L262 186 L276 214Z M251 200 L262 176 L273 200Z M254 188 L262 168 L270 188Z" fill="#1c6b4a" />
          <rect x="259.5" y="213" width="5" height="6" fill="#6b4a2b" />
          <path d="M262 160 l2 4.5 l4.8 .4 l-3.7 3.1 l1.2 4.7 l-4.3 -2.6 l-4.3 2.6 l1.2 -4.7 l-3.7 -3.1 l4.8 -.4z" fill="var(--yellow)" className="[animation:star-twinkle_2.4s_ease-in-out_infinite]" style={{ transformOrigin: "262px 166px" }} />
          {[[257, 182], [266, 186], [259, 195], [268, 198], [254, 208], [263, 207], [271, 210]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="1.6" fill={BULBS[i % 5]} className="[animation:glow_1.8s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.25}s` }} />
          ))}
        </g>
      ) : (
        // Diyas along the near hill, each with a flickering flame and a warm glow.
        <g>
          {diyas.map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>
              <circle cx={x} cy={y - 7} r="9" fill="#ffb347" opacity=".28" className="[animation:glow_2.4s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.3}s` }} />
              <path d={`M${x - 7} ${y - 3} Q${x} ${y + 5} ${x + 7} ${y - 3}Z`} fill="#b5532a" />
              <path d={`M${x - 7} ${y - 3} h14`} stroke="#e0823d" strokeWidth="1.2" />
              <path d={`M${x} ${y - 13} C${x + 3} ${y - 8} ${x + 2} ${y - 4} ${x} ${y - 4} C${x - 2} ${y - 4} ${x - 3} ${y - 8} ${x} ${y - 13}Z`} fill="#ffcf4a" style={{ transformOrigin: `${x}px ${y - 4}px`, animation: `flick ${1.4 + (i % 3) * 0.3}s ease-in-out infinite` }} />
            </g>
          ))}
        </g>
      )}
    </g>
  );
}
