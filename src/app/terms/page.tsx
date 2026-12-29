import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/site/legal";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: `Terms · ${BRAND.name}` };

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="22 December 2026">
      <p>{BRAND.name} is made and run by {BRAND.company}{BRAND.legalName && BRAND.legalName !== BRAND.company ? ` (${BRAND.legalName})` : ""} (“we”, “us”). By using {BRAND.name} you agree to these terms. They’re short on purpose.</p>

      <h2>Not medical advice</h2>
      <p>{BRAND.name} helps you keep records and spot patterns. It is not a doctor and doesn’t diagnose or treat anything. Numbers like BMI, protein targets, calorie estimates and AI suggestions are general guides. Talk to a qualified professional about your health, and in an emergency call your local emergency number.</p>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or older.</li>
        <li>Keep your sign-in to yourself. You’re responsible for what’s done with your account.</li>
        <li>Only add other people’s information (a partner, a child) when you have the right to.</li>
      </ul>

      <h2>Your data</h2>
      <p>What you put in stays yours. You give us permission to store and process it only to run the app for you, as described in the <Link href="/privacy" className="text-accent underline">privacy policy</Link>.</p>

      <h2>{BRAND.name} Plus</h2>
      <ul>
        <li>Plus adds AI features (meal estimates from photos and text, suggestions, summaries). It’s a subscription, billed through Razorpay, and renews until you cancel.</li>
        <li>Cancel any time from Settings; Plus stays on until the end of the period you paid for. Refunds are covered on the <Link href="/refunds" className="text-accent underline">cancellation and refunds</Link> page.</li>
        <li>We may change the price with at least 30 days’ notice in the app; it applies from your next renewal.</li>
      </ul>

      <h2>Food data</h2>
      <p>Food numbers are estimates. Some come from <a href="https://world.openfoodfacts.org">Open Food Facts</a> (available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License</a>), the <a href="https://www.anuvaad.org.in/indian-nutrient-databank/">Indian Nutrient Databank</a>, the Indian Food Composition Tables 2017 (National Institute of Nutrition, ICMR) and USDA FoodData Central.</p>

      <h2>Fair use</h2>
      <p>Don’t misuse the app: no attacks, scraping, reselling, or anything illegal. We may suspend accounts that do.</p>

      <h2>The app as it is</h2>
      <p>We work to keep {BRAND.name} running and your data safe, but it’s provided as it is, without guarantees it will always be available or error-free. As far as the law allows, we aren’t liable for indirect losses, and our total liability is limited to what you paid us in the last 12 months.</p>

      <h2>Changes and contact</h2>
      <p>We may update these terms; we’ll tell you in the app before important changes apply. These terms are governed by the laws of India. Questions: <Contact />.</p>
    </LegalPage>
  );
}
