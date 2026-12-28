import "server-only";

import { createClient } from "@supabase/supabase-js";
import { watchWrites } from "./watch-writes";

/**
 * Service-role client. Bypasses RLS — only use for narrowly scoped server
 * tasks (reading/writing encrypted household secrets) after the caller's
 * membership has already been verified with the user client.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: watchWrites },
  });
}
