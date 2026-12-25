import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { logDose } from "@/app/(app)/medicines/actions";

/**
 * "Taken" on a medicine reminder (the service worker, with the signed-in cookies), same-origin only.
 * Your own dose: { medicineId, time, date }. "{name} took it" on a family heads-up: { ownerId, medicineIds, time, date },
 * which needs write access to their Medicines (logDose checks it).
 */
const body = z.union([
  z.object({ medicineId: z.uuid(), time: z.string().regex(/^\d{2}:\d{2}$/), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ ownerId: z.uuid(), medicineIds: z.array(z.uuid()).min(1).max(20), time: z.string().regex(/^\d{2}:\d{2}$/), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
]);

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid dose" }, { status: 400 });
  let session;
  try {
    session = await getSession();
  } catch {
    return NextResponse.json({ error: "Sign in again" }, { status: 401 });
  }
  const t = await getT(session);
  const at = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: session.profile.timezone });
  const d = parsed.data;

  if ("medicineId" in d) {
    const { data: med } = await session.supabase.from("medicines").select("name").eq("id", d.medicineId).eq("owner_id", session.userId).maybeSingle();
    if (!med) return NextResponse.json({ error: "Unknown medicine" }, { status: 404 });
    const r = await logDose(d.medicineId, session.userId, d.date, d.time, "taken");
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, title: `💊 ${t("{name} logged", { name: med.name })}`, message: t("Taken at {time}.", { time: at }) });
  }

  // For someone else: only their medicines, only with write access to them.
  if (d.ownerId !== session.userId && session.accessTo("medicines", d.ownerId) !== "write") return NextResponse.json({ error: "No access" }, { status: 403 });
  const { data: meds } = await session.supabase.from("medicines").select("id").eq("owner_id", d.ownerId).in("id", d.medicineIds);
  if (!meds?.length) return NextResponse.json({ error: "Unknown medicine" }, { status: 404 });
  for (const m of meds as { id: string }[]) {
    const r = await logDose(m.id, d.ownerId, d.date, d.time, "taken");
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
  }
  const who = session.members.find((m) => m.user_id === d.ownerId)?.display_name ?? "";
  return NextResponse.json({ ok: true, title: `💊 ${t("Logged for {name}", { name: who })}`, message: t("Taken at {time}.", { time: at }) });
}
