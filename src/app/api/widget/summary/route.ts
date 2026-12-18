import { json, widgetRoute } from "@/lib/widget/auth";
import { loadWidgetSummary } from "@/lib/widget/summary";
import { parseSections } from "@/modules/widget/summary";

/**
 * GET /api/widget/summary?sections=rings,next,arc,groceries
 * Everything a home-screen or lock-screen widget needs in one small JSON.
 * Leaving out `rings` skips the streak scan; leaving out `groceries` skips the list query.
 */
export const GET = widgetRoute(async (ctx, request) => {
  const summary = await loadWidgetSummary(ctx, parseSections(new URL(request.url).searchParams.get("sections")));
  if (!summary) return json({ error: "You're no longer in this household" }, 403);
  return json(summary);
});
