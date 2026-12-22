import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo";
import { BRAND } from "@/lib/brand";

/** The frame for the public text pages (privacy, terms): readable width, the logo, and a way back. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-bg text-fg">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
        <Link href="/" className="flex items-center gap-2 font-display text-[20px]"><LogoMark className="size-8" />{BRAND.name}</Link>
        <Link href="/login" className="rounded-full bg-ink px-4 py-2 text-[14px] font-semibold text-cream">Sign in</Link>
      </header>
      <article className="mx-auto max-w-3xl space-y-4 px-5 pb-16 text-[15px] leading-relaxed [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-[22px] [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
        <h1 className="text-[40px] leading-tight tracking-[-0.03em]">{title}<span className="text-orange">.</span></h1>
        <p className="text-[13px] text-fg-muted">Last updated {updated}</p>
        {children}
      </article>
      <SiteFooterLinks />
    </main>
  );
}

/** How to reach us about your data. */
export function Contact() {
  return BRAND.contact ? (
    <>email <a className="text-accent underline" href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a></>
  ) : (
    <>use Settings → Privacy &amp; data in the app</>
  );
}

/** The site's small print links, at the foot of every public page. */
export function SiteFooterLinks() {
  return (
    <nav className="mx-auto flex max-w-3xl flex-wrap gap-x-4 gap-y-1 border-t border-border px-5 py-6 text-[13px] text-fg-muted">
      <span>{BRAND.name} by {BRAND.company}</span>
      <Link href="/privacy" className="hover:text-fg">Privacy</Link>
      <Link href="/terms" className="hover:text-fg">Terms</Link>
      <Link href="/refunds" className="hover:text-fg">Cancellation &amp; refunds</Link>
      <Link href="/contact" className="hover:text-fg">Contact</Link>
      <a href={`https://instagram.com/${BRAND.instagram}`} target="_blank" rel="noopener noreferrer" className="hover:text-fg">Instagram</a>
    </nav>
  );
}
