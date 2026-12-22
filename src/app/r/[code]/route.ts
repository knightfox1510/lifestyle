import { NextResponse, type NextRequest } from "next/server";
import { REF_COOKIE } from "@/lib/referral";

/** A friend's link (/r/CODE): remember the code for 30 days, then show the landing page. */
export async function GET(request: NextRequest, ctx: RouteContext<"/r/[code]">) {
  const { code } = await ctx.params;
  const res = NextResponse.redirect(new URL("/", request.nextUrl.origin));
  if (/^[A-Za-z2-9]{7}$/.test(code)) res.cookies.set(REF_COOKIE, code.toUpperCase(), { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax", httpOnly: true });
  return res;
}
