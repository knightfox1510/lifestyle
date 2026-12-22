import "server-only";

import { createHash } from "node:crypto";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { bearer, looksLikeWidgetToken, type WidgetPrivacy } from "@/modules/widget/summary";

/**
 * Who is calling a /api/widget route. The widget has no cookie, so it sends
 * "Authorization: Bearer hw_…". We use the service-role client, which skips
 * row-level security, so every query made for a widget MUST be scoped by hand
 * to ctx.userId / ctx.householdId. Nothing is trusted from the request body.
 */
export type WidgetCtx = {
  db: SupabaseClient;
  tokenId: string;
  userId: string;
  householdId: string;
  name: string;
  tz: string;
  privacy: WidgetPrivacy;
};

type Cached = { ctx: Omit<WidgetCtx, "db">; exp: number; touched: number };

// Per server instance. A revoked token stops working within TTL on every
// instance; the first request after a cold start always checks the database.
const TTL_MS = 60_000;
const TOUCH_EVERY_MS = 10 * 60_000;
const cache = new Map<string, Cached>();

// Fixed-window limiter, per token: enough for a widget that refreshes every few minutes and a person tapping buttons.
const WINDOW_MS = 60_000;
const LIMIT = 90;
const hits = new Map<string, { n: number; reset: number }>();

function limited(tokenId: string, now: number) {
  const h = hits.get(tokenId);
  if (!h || h.reset <= now) {
    hits.set(tokenId, { n: 1, reset: now + WINDOW_MS });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    return 0;
  }
  h.n += 1;
  return h.n > LIMIT ? Math.ceil((h.reset - now) / 1000) : 0;
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store", ...headers } });

export const unauthorized = () => json({ error: "Invalid or revoked token" }, 401, { "WWW-Authenticate": 'Bearer realm="hearth-widget"' });

export async function authenticateWidget(request: Request): Promise<WidgetCtx | Response> {
  const token = bearer(request.headers.get("authorization"));
  if (!token || !looksLikeWidgetToken(token)) return unauthorized();
  const hash = createHash("sha256").update(token).digest("hex");
  const db = createAdminClient();
  const now = Date.now();

  let hit = cache.get(hash);
  if (!hit || hit.exp <= now) {
    const { data: tok, error: tokError } = await db.from("widget_tokens").select("id, user_id, privacy").eq("token_hash", hash).maybeSingle();
    // A database hiccup must not look like a revoked token: the app would drop its pairing.
    if (tokError) return json({ error: "Temporarily unavailable" }, 503, { "Retry-After": "30" });
    if (!tok) {
      cache.delete(hash);
      return unauthorized();
    }
    const { data: profile, error: profError } = await db.from("profiles").select("display_name, timezone, active_household_id").eq("id", tok.user_id).single();
    if (profError) return json({ error: "Temporarily unavailable" }, 503, { "Retry-After": "30" });
    if (!profile?.active_household_id) return json({ error: "Finish setting up your household in Daybeat first" }, 409);
    hit = {
      ctx: {
        tokenId: tok.id,
        userId: tok.user_id,
        householdId: profile.active_household_id,
        name: profile.display_name,
        tz: profile.timezone || "Asia/Kolkata",
        privacy: tok.privacy === "full" ? "full" : "private",
      },
      exp: now + TTL_MS,
      touched: hit?.touched ?? 0,
    };
    cache.set(hash, hit);
    if (cache.size > 2000) for (const [k, v] of cache) if (v.exp <= now) cache.delete(k);
  }

  const wait = limited(hit.ctx.tokenId, now);
  if (wait) return json({ error: "Too many requests" }, 429, { "Retry-After": String(wait) });

  if (now - hit.touched > TOUCH_EVERY_MS) {
    hit.touched = now;
    const id = hit.ctx.tokenId;
    after(async () => {
      await createAdminClient().from("widget_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", id);
    });
  }
  return { db, ...hit.ctx };
}

/** Wraps a handler: authenticates, runs it, never leaks internals. */
export function widgetRoute(handler: (ctx: WidgetCtx, request: Request) => Promise<Response>) {
  return async (request: Request) => {
    const ctx = await authenticateWidget(request);
    if (ctx instanceof Response) return ctx;
    try {
      return await handler(ctx, request);
    } catch (e) {
      console.error("widget route failed", e instanceof Error ? e.message : e);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

export async function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => null);
}
