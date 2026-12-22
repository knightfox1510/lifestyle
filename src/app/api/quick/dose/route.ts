import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { logDose } from "@/app/(app)/medicines/actions";

/** "Taken" on a medicine reminder (the service worker, with the signed-in cookies). Same-origin only; your own doses only. */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = z.object({ medicineId: z.uuid(), time: z.string().regex(/^\d{2}:\d{2}$/), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid dose" }, { status: 400 });
  let session;
  try {
    session = await getSession();
  } catch {
    return NextResponse.json({ error: "Sign in again" }, { status: 401 });
  }
  const { data: med } = await session.supabase.from("medicines").select("name").eq("id", parsed.data.medicineId).eq("owner_id", session.userId).maybeSingle();
  if (!med) return NextResponse.json({ error: "Unknown medicine" }, { status: 404 });
  const r = await logDose(parsed.data.medicineId, session.userId, parsed.data.date, parsed.data.time, "taken");
  if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
  const t = await getT(session);
  return NextResponse.json({ ok: true, title: `💊 ${t("{name} logged", { name: med.name })}`, message: t("Taken at {time}.", { time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: session.profile.timezone }) }) });
}
