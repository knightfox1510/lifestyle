import "server-only";

/** Admins are the emails in ADMIN_EMAILS (comma-separated, set in Vercel). Nobody else sees /admin. */
export function isAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}
