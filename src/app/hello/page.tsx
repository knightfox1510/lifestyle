import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { LogoMark } from "@/components/logo";
import { BRAND } from "@/lib/brand";
import { PLUS_PRICE } from "@/lib/plus";

export const metadata: Metadata = {
  title: `${BRAND.name}: health, food and home life for two`,
  description: "A diet and workout plan from your own numbers, your day planned around your meetings, 3D exercise demonstrations, medicines with alarms, and the home run together. Private by default, in English, हिन्दी and मराठी.",
};

const SHOTS = [
  { src: "/landing/today-2.webp", alt: "Today: what’s left, and your day so far in the order it happened" },
  { src: "/landing/body-2.webp", alt: "Body: readiness, sleep, steps and what to do next" },
  { src: "/landing/day-2.webp", alt: "Your day planned: meals, walks, the gym and bed, with today’s session" },
  { src: "/landing/three-d-2.webp", alt: "A bench press shown on a 3D body, with common mistakes to tap" },
  { src: "/landing/program-2.webp", alt: "Your program: the coming week’s sessions and the muscles each works" },
  { src: "/landing/food-2.webp", alt: "Food: calories and protein, with ideas when you’re short" },
  { src: "/landing/us-2.webp", alt: "Together: a weekly challenge for two and the household garden" },
];

const FEATURES: { tone: string; emoji: string; title: string; body: string }[] = [
  { tone: "bg-yellow text-ink", emoji: "☀️", title: "One screen for the day", body: "Water, meals, medicines and a check-in as rings you close, what’s next, and your week’s targets counting themselves from what you log." },
  { tone: "bg-green text-cream", emoji: "🏔️", title: "A plan from your own numbers", body: "Calories, protein, steps and a weekly workout built from your weight, goal, time and equipment. Choose your days, the days the gym is closed, no non-veg or fasting days, and swap any exercise or meal." },
  { tone: "bg-blue text-cream", emoji: "⏰", title: "Your day, planned", body: "When to eat, walk, train and get to bed, fitted around your Outlook meetings, with a nudge for walks, the gym and bed. Short on sleep? You’ll be offered an easier day." },
  { tone: "bg-orange text-ink", emoji: "🏋️", title: "See every lift in 3D", body: "More than 700 exercises on a 3D body you can turn and slow down, with the muscles lit up and common mistakes to compare. Weights from last time, and your next step up." },
  { tone: "bg-lilac text-ink", emoji: "⌚", title: "Your band, joined up", body: "The Android app brings in steps, sleep, naps, heart rate and workouts from any band that writes to Health Connect, and turns them into a readiness score." },
  { tone: "bg-surface text-fg shadow-[0_0_0_1px_var(--border)]", emoji: "🍛", title: "Food without the fuss", body: "Say it or snap it: “2 idlis, chai and a glass of water”. Protein against your target, Indian dishes built in, and foods you avoid or are allergic to left out of your meal plan." },
  { tone: "bg-surface text-fg shadow-[0_0_0_1px_var(--border)]", emoji: "💊", title: "Medicines that ring", body: "Doses, supplements and refills, with alarms in the Android app and family alerts if one is missed. Lab trends, a bladder diary, cycles, and a one-page summary for your doctor." },
  { tone: "bg-green text-cream", emoji: "🗺️", title: "Plan the year", body: "Goals with steps, a weekly review, routines, focus sessions, savings jars and a book list." },
  { tone: "bg-yellow text-ink", emoji: "💞", title: "Better together", body: "Share only what you choose with your partner. Cheer each other, take on a weekly challenge, run groceries, pantry and chores, and watch the household garden grow." },
];

/** The public landing page (signed-out visitors at "/"). */
export default function Landing() {
  return (
    <main className="min-h-dvh bg-bg text-fg">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link href="/" className="flex items-center gap-2 font-display text-[20px]"><LogoMark className="size-8" />{BRAND.name}</Link>
        <nav className="flex items-center gap-2 text-[14px] font-semibold">
          <Link href="/download" className="hidden rounded-full px-3 py-2 hover:bg-surface-2 sm:block">Android app</Link>
          <Link href="/login" className="rounded-full bg-ink px-4 py-2 text-cream">Sign in</Link>
        </nav>
      </header>

      <section className="relative overflow-hidden" style={{ background: "linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 65%, var(--bg) 100%)" }}>
        <svg aria-hidden viewBox="0 0 390 200" preserveAspectRatio="xMidYMax slice" className="pointer-events-none absolute inset-x-0 bottom-0 h-[220px] w-full">
          <circle cx="320" cy="70" r="46" fill="var(--sky-sun)" opacity=".3" className="[animation:glow_5s_ease-in-out_infinite]" />
          <circle cx="320" cy="70" r="28" fill="var(--sky-sun)" />
          <path d="M0 150 C70 110 130 120 200 142 C260 160 320 120 390 136 L390 210 L0 210Z" fill="var(--hill-far)" />
          <path d="M0 176 C80 146 150 166 230 176 C300 184 350 158 390 166 L390 210 L0 210Z" fill="var(--hill-near)" />
        </svg>
        <div className="relative mx-auto max-w-5xl px-5 pb-44 pt-10 sm:pt-16">
          <h1 className="max-w-[14ch] text-[48px] leading-[0.95] tracking-[-0.04em] sm:text-[72px]">Your home, your health, your year<span className="text-orange">.</span></h1>
          <p className="mt-4 max-w-[46ch] text-[17px] text-fg/80">{BRAND.tagline} A diet and workout plan that fits your day, medicines, sleep, food and the household, in one calm app. In English, हिन्दी and मराठी.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/login" className="pressable rounded-full bg-ink px-6 py-3.5 text-[16px] font-semibold text-cream">Start free</Link>
            <Link href="/download" className="pressable rounded-full bg-surface px-6 py-3.5 text-[16px] font-semibold shadow-[0_0_0_1px_var(--border)]">Get the Android app</Link>
          </div>
          <p className="mt-3 text-[13px] text-fg/70">Works on any phone in the browser too: open it in Chrome or Safari and add it to your home screen.</p>
        </div>
      </section>

      <section aria-label="Screens" className="relative z-10 -mt-32 overflow-x-auto pb-6">
        <ul className="mx-auto flex w-max gap-4 px-5">
          {SHOTS.map((s) => (
            <li key={s.src} className="w-[220px] shrink-0 overflow-hidden rounded-[28px] bg-surface shadow-[0_10px_40px_-12px_rgba(20,18,15,.35),0_0_0_1px_var(--border)] sm:w-[250px]">
              <Image src={s.src} alt={s.alt} width={390} height={844} className="h-auto w-full" priority={s.src.includes("today")} />
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto grid max-w-5xl gap-3 px-5 py-10 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <article key={f.title} className={`rounded-[26px] p-5 ${f.tone}`}>
            <p className="text-[30px]" aria-hidden>{f.emoji}</p>
            <h2 className="font-display mt-2 text-[24px] leading-tight">{f.title}</h2>
            <p className="mt-2 text-[15px] opacity-85">{f.body}</p>
          </article>
        ))}
      </section>

      <section className="mx-auto max-w-5xl px-5 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] bg-yellow p-6 text-ink sm:p-8">
          <div className="max-w-[52ch]">
            <h2 className="font-display text-[30px] leading-tight">Free to use. Plus for AI<span className="text-orange">.</span></h2>
            <p className="mt-2 text-[15px] opacity-85">Everything above is free, including the body plan and the 3D demonstrations. {BRAND.name} Plus ({PLUS_PRICE}) adds the AI: meals from a photo or a sentence, a weekly coach, meal plans and recipes, medicine checks and report reading. Or bring your own free Google Gemini key.</p>
          </div>
          <Link href="/login" className="pressable rounded-full bg-ink px-6 py-3.5 text-[16px] font-semibold text-cream">Start free</Link>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 pb-10">
        <div className="rounded-[26px] bg-ink p-6 text-cream sm:p-8">
          <h2 className="font-display text-[30px] leading-tight">Private by default<span className="text-orange">.</span></h2>
          <ul className="mt-4 grid gap-2 text-[15px] opacity-90 sm:grid-cols-2">
            <li>✓ Your health data is yours: your partner sees only what you share.</li>
            <li>✓ No ads, and your data is never sold.</li>
            <li>✓ Download everything, or delete your account, any time.</li>
            <li>✓ Progress photos never leave your account, not even to AI.</li>
            <li>✓ The body plan and daily schedule are worked out by fixed rules, not by AI.</li>
            <li>✓ Health estimates are a guide, not medical advice.</li>
          </ul>
          <p className="mt-4 text-[13px] opacity-70"><Link href="/privacy" className="underline">Read the privacy policy</Link></p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 pb-12 text-center">
        <h2 className="font-display text-[34px] leading-tight">Start with what you need<span className="text-orange">.</span></h2>
        <p className="mx-auto mt-2 max-w-[48ch] text-[15px] text-fg-muted">Pick what you’re here for (fat loss, health, the home, the year ahead) and {BRAND.name} shows just that. Add the rest whenever you like.</p>
        <Link href="/login" className="pressable mt-5 inline-block rounded-full bg-ink px-7 py-3.5 text-[16px] font-semibold text-cream">Start free</Link>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-[13px] text-fg-muted">
          <span>© {new Date().getFullYear()} {BRAND.name} by {BRAND.company}</span>
          <nav className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/privacy" className="hover:text-fg">Privacy</Link>
            <Link href="/terms" className="hover:text-fg">Terms</Link>
            <Link href="/refunds" className="hover:text-fg">Refunds</Link>
            <Link href="/contact" className="hover:text-fg">Contact</Link>
            <a href={`https://instagram.com/${BRAND.instagram}`} target="_blank" rel="noopener noreferrer" className="hover:text-fg">Instagram</a>
            <Link href="/download" className="hover:text-fg">Android app</Link>
            <Link href="/login" className="hover:text-fg">Sign in</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
