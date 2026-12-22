import { z } from "zod";
import { getSession } from "@/lib/session";
import { AiError } from "@/lib/ai/gemini";
import { aiHandler, runJson } from "@/lib/ai/run";
import { SAFETY_INSTRUCTIONS } from "@/lib/ai/context";
import { bodyRecapSchema } from "@/lib/ai/body-recap-schema";
import { aiLanguageLine } from "@/lib/i18n/server";
import { loadMonthRecap } from "@/lib/body-recap";
import { todayIn } from "@/lib/dates";

export const maxDuration = 60;

/**
 * The coach's note on a month of body recomposition, from the numbers only (weight, body fat, waist,
 * lean mass, lifts, protein and calories). Never photos. The same numbers give the cached answer for 30 days.
 */
export async function POST(request: Request) {
  return aiHandler(async () => {
    const session = await getSession();
    const { month } = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(await request.json());
    if (month > todayIn(session.profile.timezone).slice(0, 7)) throw new AiError("That month hasn't happened yet.");
    if (!session.isModuleEnabled("body_recomp")) throw new AiError("Body tracking is off.", 403);
    const { recap, food } = await loadMonthRecap(session, session.userId, month);
    if (!recap.weight && !recap.sets && !food) throw new AiError("There isn't enough logged this month for a note yet.");
    const facts = [
      recap.weight ? `Weight ${recap.weight.start} → ${recap.weight.end} kg (${recap.weight.change > 0 ? "+" : ""}${recap.weight.change}).` : "Fewer than two weigh-ins.",
      recap.bodyFat ? `Body fat ${recap.bodyFat.start}% → ${recap.bodyFat.end}%.` : null,
      recap.lean ? `Lean mass ${recap.lean.start} → ${recap.lean.end} kg.` : null,
      recap.waist ? `Waist ${recap.waist.start} → ${recap.waist.end} cm.` : null,
      `Lifting: ${recap.liftDays} days, ${recap.sets} sets.`,
      recap.lifts.length ? `Lifts, early vs late in the month (estimated 1RM): ${recap.lifts.map((l) => `${l.name} ${l.start} → ${l.end} kg`).join("; ")}.` : null,
      food ? `Food logged on ${food.loggedDays} days: average ${food.avgKcal} kcal and ${food.avgProtein} g protein a day.` : "No food logged.",
    ].filter(Boolean).join("\n");
    return runJson(session, {
      feature: "body_recap",
      schema: bodyRecapSchema,
      temperature: 0.4,
      cache: { key: `${month}\n${facts}`, days: 30 },
      system: `${SAFETY_INSTRUCTIONS}\nYou are their body-recomposition coach. Their goal is fat loss while keeping or building muscle. Judge the month from the numbers only: a good fat-loss pace is 0.25–1% of body weight a week; lean mass and lifts holding during a deficit means muscle kept; protein around 1.6 g per kg helps. Be specific, warm and brief. Don't invent numbers.\n${aiLanguageLine(session)}`,
      parts: [{ text: `Month ${month}.\n${facts}\n\nWrite: a two-sentence summary, up to 3 things that went well, and up to 3 specific things to do next month.` }],
    });
  });
}
