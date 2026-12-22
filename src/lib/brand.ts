/** The public name and a few site-wide facts, in one place (a rename only changes this file and the Android label). */
export const BRAND = {
  name: "Daybeat",
  /** The company behind it (shown as "Daybeat by ChillarFlow"; payments show this name on statements). */
  company: "ChillarFlow",
  instagram: "daybeathq",
  tagline: "Health, food and home life, for you and your partner.",
  site: process.env.NEXT_PUBLIC_SITE_URL ?? "https://hearth-nine-lake.vercel.app",
  /** Where privacy and data requests go; set NEXT_PUBLIC_CONTACT_EMAIL in Vercel. */
  contact: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? null,
  /** For the contact page (Razorpay and India's consumer rules ask for these). Set in Vercel; never in the code. */
  legalName: process.env.NEXT_PUBLIC_LEGAL_NAME ?? null,
  address: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS ?? null,
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE ?? null,
  /** The grievance officer under India's DPDP Act (a name; the contact email is used to reach them). */
  grievanceOfficer: process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER ?? null,
} as const;

/** Bump when the consent wording changes in a way that matters: everyone is asked again. */
export const CONSENT_VERSION = "2026-12";
