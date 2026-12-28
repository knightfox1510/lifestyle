import "server-only";

/**
 * The fetch every server database client uses: a save the database refuses is recorded (and the admins are told),
 * even where the calling code doesn't look at the error. Only the method, table and the database's short message are
 * kept, never the values being saved.
 */
const QUIET = new Set(["app_errors", "notification_log"]);

export function failedWrite(method: string, url: string, status: number): string | null {
  if (method === "GET" || method === "HEAD" || status < 400) return null;
  // 409 is "already there": several places rely on it to do something once.
  if (status === 409) return null;
  const table = /\/rest\/v1\/(?:rpc\/)?([a-z0-9_]+)/.exec(url)?.[1];
  return table && !QUIET.has(table) ? table : null;
}

export const watchWrites: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  try {
    const method = (init?.method ?? "GET").toUpperCase();
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const table = failedWrite(method, url, res.status);
    if (table) {
      const body = (await res.clone().json().catch(() => null)) as { code?: string; message?: string } | null;
      const { logAppError } = await import("@/lib/error-log");
      await logAppError({ source: "server", path: `db/${table}`, message: `${method} ${table} refused (${res.status}) ${body?.code ?? ""} ${body?.message ?? ""}`.trim() });
    }
  } catch {
    /* recording must never break the save itself */
  }
  return res;
};
