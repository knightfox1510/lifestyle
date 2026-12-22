/** The latest Android app build, as CI publishes it (public bucket "downloads"). */
export type AppRelease = { versionCode: number; versionName: string; url: string; size: number; publishedAt: string; notes: string };

export async function latestRelease(): Promise<AppRelease | null> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  try {
    const res = await fetch(`${base}/storage/v1/object/public/downloads/latest.json`, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    const j = (await res.json()) as Partial<AppRelease>;
    return typeof j.versionCode === "number" && typeof j.url === "string" ? (j as AppRelease) : null;
  } catch {
    return null;
  }
}
