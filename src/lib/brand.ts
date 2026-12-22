/** The public name and a few site-wide facts, in one place (a rename only changes this file and the Android label). */
export const BRAND = {
  name: "Hearth",
  tagline: "Health, food and home life, for you and your partner.",
  site: process.env.NEXT_PUBLIC_SITE_URL ?? "https://hearth-nine-lake.vercel.app",
  /** Where privacy and data requests go; set NEXT_PUBLIC_CONTACT_EMAIL in Vercel. */
  contact: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? null,
} as const;
