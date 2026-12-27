import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Card } from "@/components/ui";
import type { NutritionGoals } from "@/lib/types";
import { personFacts } from "@/lib/ai/person-facts";
import { GoalsForm } from "./goals-form";

export const metadata = { title: "Food targets" };

export default async function GoalsPage() {
  const session = await getSession();
  const ownerId = session.subject.user_id;
  // Your own targets live on My targets (with weight, steps and water); this page is for someone you share with.
  if (ownerId === session.userId) redirect("/targets#food");
  const canWrite = session.accessTo("food_diary", ownerId) === "write";
  const facts = await personFacts(session, ownerId);
  return (
    <div className="space-y-4">
      {session.isModuleEnabled("body_recomp") ? (
        <p className="text-sm text-fg-muted">
          Goals work from your weight, height and activity. See BMI, a healthy weight range and calories to maintain on{" "}
          <Link href="/body" className="text-accent underline">Body</Link>.
        </p>
      ) : null}
      <p className="text-[13px]"><Link href="/targets" className="text-accent underline">All your targets in one place →</Link></p>
      <Card>
        <GoalsForm
          ownerId={ownerId}
          goals={facts.nutrition as NutritionGoals | null}
          canWrite={canWrite}
          maintenance={facts.maintenance}
          weight={facts.weight}
          defaultUseHealth={session.profile.ai_use_medical_history}
        />
      </Card>
    </div>
  );
}
