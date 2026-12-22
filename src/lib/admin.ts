import "server-only";

/** Admins are the emails in ADMIN_EMAILS (comma-separated, set in Vercel). Nobody else sees /admin. */
export function isAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}

let cached: { at: number; ids: string[] } | null = null;

/** The admins' user ids (from ADMIN_EMAILS), cached for an hour. */
export async function adminUserIds(): Promise<string[]> {
  const emails = (process.env.ADMIN_EMAILS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!emails.length || !process.env.SUPABASE_SERVICE_ROLE_KEY) return [];
  if (cached && Date.now() - cached.at < 3_600_000) return cached.ids;
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const db = createAdminClient();
  const ids: string[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    const list = data?.users ?? [];
    for (const u of list) if (u.email && emails.includes(u.email.toLowerCase())) ids.push(u.id);
    if (list.length < 1000 || ids.length === emails.length) break;
  }
  cached = { at: Date.now(), ids };
  return ids;
}
