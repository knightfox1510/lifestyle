import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validUnsubscribe } from "@/lib/email";
import { BRAND } from "@/lib/brand";

/** The "stop these emails" link (and mail apps' one-click unsubscribe). Signed per person. */
async function handle(request: NextRequest) {
  const u = request.nextUrl.searchParams.get("u") ?? "";
  const s = request.nextUrl.searchParams.get("s") ?? "";
  const ok = /^[0-9a-f-]{36}$/.test(u) && validUnsubscribe(u, s);
  if (ok) await createAdminClient().from("notification_prefs").upsert({ user_id: u, emails: false }, { onConflict: "user_id" });
  if (request.method === "POST") return new NextResponse(null, { status: ok ? 200 : 400 });
  const msg = ok ? "Done: no more emails from Daybeat. Reminders in the app aren't affected, and you can turn emails back on in Settings → Notifications." : "This link didn't work. Turn emails off in Settings → Notifications instead.";
  return new NextResponse(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${BRAND.name}</title><body style="font-family:system-ui,sans-serif;background:#f3eee3;color:#14120f;display:grid;place-items:center;min-height:100vh;margin:0"><div style="max-width:420px;padding:24px;text-align:center"><p style="font-size:40px;margin:0">${ok ? "✓" : "⚠️"}</p><p style="font-size:17px;line-height:1.5">${msg}</p><p><a href="${BRAND.site}" style="color:#1f7a63">Open ${BRAND.name}</a></p></div></body>`, { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
export const GET = handle;
export const POST = handle;
