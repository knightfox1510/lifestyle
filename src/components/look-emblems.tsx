/**
 * The emblem in page headers, one per look: the sun (Classic), a snowflake (Winter), a weight plate (Strength),
 * an open book (Books), a flower (Garden), a sun over a wave (Ocean). All are drawn; CSS shows the current look's
 * (`.look-emblem-*` in globals.css), so server pages need no session. Drawn in an 80×80 box around (40, 40).
 */
export function LookEmblems({ only }: { only?: string } = {}) {
  // `only`: draw just that look's emblem, always shown (the previews in Settings).
  const g = (look: string) => (only ? (only === look ? "" : "hidden") : `look-emblem look-emblem-${look}`);
  return (
    <>
      <g className={g("classic")}>
        <circle cx="40" cy="40" r="32" fill="var(--sky-sun)" opacity=".3" className="[animation:glow_5s_ease-in-out_infinite]" />
        <circle cx="40" cy="40" r="18" fill="var(--sky-sun)" />
      </g>
      <g className={g("winter")}>
        <circle cx="40" cy="40" r="30" fill="var(--sky-sun)" opacity=".55" />
        <g stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" fill="none">
          {[0, 60, 120].map((a) => (
            <g key={a} transform={`rotate(${a} 40 40)`}>
              <path d="M40 18 V62" />
              <path d="M40 24 l-6 -6 M40 24 l6 -6 M40 56 l-6 6 M40 56 l6 6" />
            </g>
          ))}
        </g>
      </g>
      <g className={g("strength")}>
        <rect x="4" y="37" width="72" height="6" rx="3" fill="var(--sky-sun)" />
        <circle cx="40" cy="40" r="24" fill="var(--accent)" />
        <circle cx="40" cy="40" r="17" fill="none" stroke="var(--sky-sun)" strokeWidth="2" opacity=".6" />
        <circle cx="40" cy="40" r="5" fill="var(--sky-mid)" />
      </g>
      <g className={g("books")}>
        <path d="M40 26 C30 20 18 20 8 23 V58 C18 55 30 55 40 61 Z" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M40 26 C50 20 62 20 72 23 V58 C62 55 50 55 40 61 Z" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M15 32 H33 M15 39 H33 M15 46 H30 M47 32 H65 M47 39 H65 M47 46 H62" stroke="var(--hill-far)" strokeWidth="2" strokeLinecap="round" />
      </g>
      <g className={g("garden")}>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx="40" cy="25" rx="9" ry="13" fill="#f2a7bf" opacity=".95" transform={`rotate(${a} 40 40)`} />
        ))}
        <circle cx="40" cy="40" r="8" fill="var(--sky-sun)" />
      </g>
      <g className={g("ocean")}>
        <circle cx="40" cy="40" r="20" fill="var(--sky-sun)" />
        <path d="M2 50 C12 44 20 44 30 50 S48 56 58 50 S72 44 78 50 V80 H2 Z" fill="var(--hill-far)" />
        <path d="M2 50 C12 44 20 44 30 50 S48 56 58 50 S72 44 78 50" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      </g>
    </>
  );
}
