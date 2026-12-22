import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/site/legal";
import { BRAND } from "@/lib/brand";
import { PLUS_PRICE } from "@/lib/plus";

export const metadata: Metadata = { title: `Cancellation and refunds · ${BRAND.name}` };

export default function Refunds() {
  return (
    <LegalPage title="Cancellation and refunds" updated="23 December 2026">
      <p>{BRAND.name} is free to use. {BRAND.name} Plus ({PLUS_PRICE}, or yearly where offered) adds the AI features. This page covers paying for Plus, cancelling it, and getting money back.</p>

      <h2>Cancelling</h2>
      <ul>
        <li>Cancel any time in the app: <b>Settings → Daybeat Plus → Cancel Plus</b>. No call, no email needed.</li>
        <li>Plus stays on until the end of the period you’ve paid for, then stops. You won’t be charged again.</li>
        <li>Everything you’ve logged stays yours and keeps working on the free plan.</li>
      </ul>

      <h2>Refunds</h2>
      <ul>
        <li><b>Charged by mistake</b> (charged twice, charged after you cancelled, or a payment that didn’t switch Plus on): a full refund of that charge.</li>
        <li><b>First payment:</b> if Plus isn’t for you, ask within 7 days of your first payment for a full refund.</li>
        <li>Otherwise we don’t refund part of a period you’ve already started; cancelling stops the next charge.</li>
        <li>Refunds go back to the way you paid (UPI, card or netbanking) through Razorpay, usually within 5–7 working days of approval.</li>
      </ul>
      <p>To ask for a refund, <Contact /> with the email you sign in with and the payment date. We reply within 2 working days.</p>

      <p>Payments are made to {BRAND.company}, the company behind {BRAND.name}, and show under that name on your bank or UPI statement.</p>

      <h2>Delivery</h2>
      <p>{BRAND.name} is an online service: nothing is shipped. Plus switches on in the app as soon as the payment is confirmed, usually within a minute.</p>

      <h2>Free time</h2>
      <p>A free trial or a free month from a friend’s link isn’t a payment, so there’s nothing to refund; it simply ends on its date.</p>

      <p>See also the <Link href="/terms" className="text-accent underline">terms</Link> and the <Link href="/contact" className="text-accent underline">contact page</Link>.</p>
    </LegalPage>
  );
}
