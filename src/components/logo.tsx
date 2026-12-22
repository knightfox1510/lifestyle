import { cx } from "@/components/ui";

/** Daybeat mark: the app's day ring, closing from morning yellow to evening orange, with a pulse inside. */
export function LogoMark({ className, title = "Daybeat" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} role="img" aria-label={title}>
      <defs>
        <linearGradient id="logo-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f7d67" />
          <stop offset="1" stopColor="#1b5546" />
        </linearGradient>
        <linearGradient id="logo-arc" x1="0.7" y1="0" x2="0.1" y2="0.9">
          <stop offset="0" stopColor="#f7c457" />
          <stop offset="1" stopColor="#ef7a3c" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="url(#logo-bg)" />
      <circle cx="256" cy="256" r="150" fill="none" stroke="#ffffff24" strokeWidth="40" />
      <path d="M256 106 A150 150 0 1 1 126.1 331" fill="none" stroke="url(#logo-arc)" strokeWidth="40" strokeLinecap="round" />
      <circle cx="126.1" cy="331" r="31" fill="#eb6834" />
      <path d="M142 262 H200 L227 196 L262 324 L289 236 L305 262 H370" fill="none" stroke="#f8f3e9" strokeWidth="28" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Mark + wordmark. */
export function Logo({ size = "md", tagline }: { size?: "sm" | "md" | "lg"; tagline?: string }) {
  const mark = { sm: "size-8", md: "size-10", lg: "size-16" }[size];
  const text = { sm: "text-base", md: "text-lg", lg: "text-3xl" }[size];
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={cx(mark, "shrink-0 drop-shadow-sm")} />
      <span className="min-w-0">
        <span className={cx("block font-semibold leading-tight tracking-tight", text)}>Daybeat</span>
        {tagline ? <span className="block truncate text-xs text-fg-muted">{tagline}</span> : null}
      </span>
    </span>
  );
}
