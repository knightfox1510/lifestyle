import "server-only";

import { EQUIPMENT_LABEL, EXERCISE_BY_ID, LIBRARY, alternativesFor } from "@/modules/fitness/library";
import { alsoWorked } from "@/modules/fitness/circuit-muscles";
import { routinesOf } from "@/modules/fitness/circuit";
import type { AppSession } from "@/lib/session";
import { addDays } from "@/lib/dates";
import { dowOf, type BodyPlan, planDayOn } from "@/lib/recomp";
import { availableEquipment, type PlanDay } from "@/modules/recomp/plan";
import { exerciseInfo, isMuscle, setsByMuscle, type Muscle, type StrengthSet } from "@/modules/body/muscles";
import { nextWeight, plannedSets, sessionMuscles, weekGaps } from "@/modules/body/training";
import type { SessionMove } from "@/components/body/training-cards";

const LOWER: Muscle[] = ["quads", "hamstrings", "glutes", "calves"];
const SHOWN: Muscle[] = ["chest", "upper_back", "lats", "shoulders", "quads", "hamstrings", "glutes", "calves", "biceps", "triceps", "abs"];

/** Today's session moves with weights from your history, and this week's sets per muscle with the gaps. Your own. */
export async function loadTraining(session: AppSession, today: string, plan: BodyPlan | null, w: PlanDay | null) {
  const monday = addDays(today, -dowOf(today));
  const [{ data }, { data: circuits }, { data: medical }] = await Promise.all([
    session.supabase.from("strength_sets").select("performed_on, exercise, muscle, weight_kg, reps").eq("owner_id", session.userId).gte("performed_on", addDays(today, -60)).limit(5000),
    session.supabase.from("workout_logs").select("performed_on, kind, title, external_id").eq("owner_id", session.userId).eq("status", "done").eq("kind", "other").gte("performed_on", monday).lte("performed_on", today).limit(500),
    session.isModuleEnabled("medical_records") ? session.supabase.from("medical_profiles").select("sex").eq("owner_id", session.userId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const sex = (medical as { sex: "female" | "male" | "other" | null } | null)?.sex ?? null;
  const sets = ((data ?? []) as StrengthSet[]).filter((s) => isMuscle(s.muscle));

  // Today's moves: last time's sets of the same lift (by the library's name, so aliases match), and today's weight.
  const moves: SessionMove[] = (w?.exercises ?? []).map((x) => {
    const name = exerciseInfo(x.name)?.name ?? x.name;
    const mine = sets.filter((s) => (exerciseInfo(s.exercise)?.name ?? s.exercise) === name && s.weight_kg != null && s.performed_on < today);
    const lastDay = mine.reduce<string | null>((a, s) => (!a || s.performed_on > a ? s.performed_on : a), null);
    const last = mine.filter((s) => s.performed_on === lastDay).map((s) => ({ weight: Number(s.weight_kg), reps: s.reps }));
    const muscle = exerciseInfo(x.name)?.muscle ?? null;
    const nw = nextWeight(x.reps, last, muscle ? LOWER.includes(muscle) : false);
    const best = last.length ? last.reduce((a, s) => (s.weight > a.weight || (s.weight === a.weight && s.reps > a.reps) ? s : a)) : null;
    const lib = EXERCISE_BY_ID.get(x.id);
    // A day changed to another session has nothing to swap in the week's plan.
    const alternatives = lib && plan && !plan.day_swaps?.[today] ? alternativesFor(lib, [...availableEquipment(plan.setup)]).filter((a) => !plan.setup.hurts?.includes(a.id) && !w?.exercises?.some((y) => y.id === a.id)).slice(0, 8).map((a) => ({ id: a.id, name: a.name, equipment: EQUIPMENT_LABEL[a.equipment] })) : [];
    return { alternatives, id: x.id, name: x.name, sets: x.sets, reps: x.reps, weight: nw?.weight ?? null, up: nw?.up ?? false, last: best ? `${best.weight} × ${best.reps}` : null, muscle };
  });
  // Once anything is logged today the figure shows what you actually worked; until then, what the session will.
  const did = sets.filter((s) => s.performed_on === today);
  const lifted = sessionMuscles(did.map((s) => ({ id: LIBRARY.find((e) => e.name === (exerciseInfo(s.exercise)?.name ?? s.exercise))?.id ?? "" })));
  const own = did.filter((s) => !LIBRARY.some((e) => e.name === (exerciseInfo(s.exercise)?.name ?? s.exercise))).map((s) => s.muscle as Muscle);
  const circuit = alsoWorked(((circuits ?? []) as { performed_on: string; kind: string; title: string; external_id: string | null }[]).filter((x) => x.performed_on === today), routinesOf(plan?.setup.routines));
  const workedMain = [...new Set([...lifted.main, ...own])];
  const workedHelp = [...new Set([...lifted.help, ...circuit])].filter((m) => !workedMain.includes(m));
  const worked = workedMain.length + workedHelp.length > 0;
  const { main, help } = worked ? { main: workedMain, help: workedHelp } : sessionMuscles(w?.exercises);

  // This week: sets done since Monday, and what the plan's remaining days add.
  const done = setsByMuscle(sets, monday);
  const rest: PlanDay[] = plan
    ? Array.from({ length: 6 - dowOf(today) }, (_, i) => addDays(today, i + 1)).map((d) => planDayOn(plan, d).workout)
    : [];
  const coming = plannedSets(rest);
  const rows = SHOWN.map((m) => ({ muscle: m, done: done[m], planned: coming[m] })).filter((r) => r.done + r.planned > 0 || plan);
  const gaps = weekGaps(done, rest, plan ? availableEquipment(plan.setup) : null, plan?.setup.hurts);
  const also = alsoWorked((circuits ?? []) as { kind: string; title: string; external_id: string | null }[], routinesOf(plan?.setup.routines));
  return { moves, main, help, worked, sex, also, rows: rows.length && (sets.some((s) => s.performed_on >= monday) || plan) ? rows : [], gaps: plan || sets.length ? gaps : [] };
}
