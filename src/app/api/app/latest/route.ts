import { latestRelease } from "@/lib/app-release";

/** The newest Android build, for the in-app "update available" note. Public, cached 5 minutes. */
export async function GET() {
  const r = await latestRelease();
  return Response.json(r ? { versionCode: r.versionCode, versionName: r.versionName, publishedAt: r.publishedAt } : { versionCode: null }, { headers: { "Cache-Control": "public, max-age=300" } });
}
