import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

const clip = (s: unknown, n: number) => (s == null ? null : String(s).slice(0, n));
/** Pages only: query strings can carry dates, names or ids. */
const pathOnly = (p: unknown) => (p == null ? null : String(p).split(/[?#]/)[0].slice(0, 300));

/** Saves one error (best effort: logging must never break the request). */
export async function logAppError(e: { source: "server" | "client"; userId?: string | null; path?: unknown; message: unknown; digest?: unknown; stack?: unknown; userAgent?: unknown }) {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
    await createAdminClient().from("app_errors").insert({
      source: e.source,
      user_id: e.userId ?? null,
      path: pathOnly(e.path),
      message: clip(e.message, 500) ?? "Unknown error",
      digest: clip(e.digest, 100),
      stack: clip(e.stack, 2000),
      user_agent: clip(e.userAgent, 300),
    });
    await alertAdmins(String(e.message ?? "Unknown error"), pathOnly(e.path));
  } catch {
    /* ignore */
  }
}

let lastAlert = 0;

/** A push to the admins when something breaks: at most one an hour (per server, and per hour in the log). */
async function alertAdmins(message: string, path: string | null) {
  if (Date.now() - lastAlert < 3_600_000) return;
  lastAlert = Date.now();
  const { adminUserIds } = await import("@/lib/admin");
  const { notifyUser } = await import("@/lib/push");
  const ids = await adminUserIds();
  const hour = new Date().toISOString().slice(0, 13);
  const db = createAdminClient();
  await Promise.allSettled(ids.map((id) => notifyUser(db, id, { kind: "app_error", refKey: `error:${hour}`, title: "⚠️ Daybeat ran into a problem", body: `${path ?? "?"}: ${message.slice(0, 120)}`, url: "/admin#errors" })));
}
