import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/site/legal";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: `Contact · ${BRAND.name}` };

export default function ContactPage() {
  return (
    <LegalPage title="Contact us" updated="23 December 2026">
      <p>Questions, problems, payments or your data: we read everything and reply within 2 working days.</p>
      <ul>
        {BRAND.contact ? <li><b>Email:</b> <a className="text-accent underline" href={`mailto:${BRAND.contact}`}>{BRAND.contact}</a></li> : null}
        {BRAND.phone ? <li><b>Phone:</b> <a className="text-accent underline" href={`tel:${BRAND.phone.replace(/\s/g, "")}`}>{BRAND.phone}</a> (Mon–Fri, 10:00–18:00 IST)</li> : null}
        <li><b>In the app:</b> Family → You → Help &amp; feedback.</li>
        <li><b>Instagram:</b> <a className="text-accent underline" href={`https://instagram.com/${BRAND.instagram}`} target="_blank" rel="noopener noreferrer">@{BRAND.instagram}</a></li>
        <li><b>Operated by:</b> {BRAND.legalName ?? BRAND.company}{BRAND.legalName && BRAND.legalName !== BRAND.company ? ` (${BRAND.company})` : ""}</li>
        {BRAND.address ? <li><b>Address:</b> {BRAND.address}</li> : null}
      </ul>

      <h2>Grievance officer</h2>
      <p>Under India’s Digital Personal Data Protection Act, 2023, you can raise a complaint about how your personal data is handled with our grievance officer{BRAND.grievanceOfficer ? <>, <b>{BRAND.grievanceOfficer}</b></> : ""}: <Contact />. Please include the email you sign in with. We acknowledge within 2 working days and resolve within 30 days. If you’re not satisfied, you can complain to the Data Protection Board of India.</p>

      <h2>Your data</h2>
      <p>You can download everything or delete your account yourself in the app (Settings → Privacy &amp; data). Withdrawing consent works the same way: deleting your account stops all processing and removes your data. See the <Link href="/privacy" className="text-accent underline">privacy policy</Link>.</p>

      <h2>Payments</h2>
      <p>For Plus payments and refunds, see <Link href="/refunds" className="text-accent underline">cancellation and refunds</Link>.</p>
    </LegalPage>
  );
}
