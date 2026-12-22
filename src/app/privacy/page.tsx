import Link from "next/link";
import type { Metadata } from "next";
import { Contact, LegalPage } from "@/components/site/legal";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = { title: `Privacy policy · ${BRAND.name}` };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="22 December 2026">
      <p>{BRAND.name} helps you keep track of your health, food, fitness and household, alone or with a partner. Much of what you put in is sensitive, so this page says plainly what we collect, why, where it lives, and what you can do about it.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account:</b> your email address, name, language and time zone, and the household you belong to.</li>
        <li><b>What you log:</b> for the features you use: food, water, medicines and supplements, weight and body measurements, workouts and lifts, sleep and steps from your phone, check-ins, journal, goals and tasks, medical records and lab results, bladder diary, cycle, groceries, recipes, chores, savings jars and the rest.</li>
        <li><b>Photos and files</b> you add (meal photos, documents, progress photos).</li>
        <li><b>Technical:</b> sign-in cookies, notification subscriptions for your devices, and basic, anonymous page-speed measurements.</li>
      </ul>

      <h2>Why</h2>
      <p>Only to run the app for you: show your day and trends, send the reminders you turn on, share with your partner what you choose, and (if you use them) AI features. No advertising, no profiling for others, and we never sell your data.</p>

      <h2>Who can see it</h2>
      <ul>
        <li><b>You.</b> Everything you log is private to you by default.</li>
        <li><b>Your partner or household</b> sees only what you share in Settings → Sharing, and household things like the grocery list. Progress photos are never shared.</li>
        <li><b>No one else</b> at {BRAND.name} looks at your entries. Admin tools show counts only, never your data.</li>
      </ul>

      <h2>Where it lives, and who helps us</h2>
      <ul>
        <li><b>Supabase</b> stores your data in India (Mumbai). <b>Vercel</b> runs the app in India (Mumbai).</li>
        <li><b>Google</b>, if you sign in with Google; and <b>Google Gemini</b> when you use an AI feature: only the text, photo or records that feature needs are sent, records you mark “don’t use for AI” are left out, and progress photos are never sent.</li>
        <li><b>Razorpay</b> handles payments for {BRAND.name} Plus. We never see or store your card or UPI details.</li>
        <li><b>Push services</b> (Google, Apple, Mozilla) deliver notifications to your devices.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>For as long as you have an account. Delete something and it’s gone; delete your account (Settings → Privacy &amp; data) and your data is removed, except shared household items your partner still uses. Backups roll over within 30 days.</p>

      <h2>Your rights</h2>
      <ul>
        <li>See and download all your data: Settings → Privacy &amp; data → Download.</li>
        <li>Correct anything by editing it in the app.</li>
        <li>Delete your account and data at any time.</li>
        <li>Stop AI use of your records, turn notifications off, or stop sharing, whenever you like.</li>
      </ul>
      <p>For any question, a correction you can’t make yourself, or a complaint, <Contact />. We reply within 30 days. Our grievance officer and other ways to reach us are on the <Link href="/contact" className="text-accent underline">contact page</Link>.</p>

      <h2>Consent</h2>
      <p>When you start using {BRAND.name}, you confirm you’re 18 or older and consent to us processing what you log, including health data, for the purposes above. You can withdraw that consent at any time by deleting your account (Settings → Privacy &amp; data), which stops all processing and removes your data.</p>

      <h2>Children</h2>
      <p>{BRAND.name} is for adults (18+). Parents can keep records about their children (feeds, sleep, vaccines); those belong to the parent’s household.</p>

      <h2>Changes</h2>
      <p>If we change this policy in a way that matters, we’ll tell you in the app before it applies.</p>
    </LegalPage>
  );
}
