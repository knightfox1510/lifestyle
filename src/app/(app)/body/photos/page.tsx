import { Lock } from "lucide-react";
import { getSession } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { todayIn } from "@/lib/dates";
import { Card, EmptyState } from "@/components/ui";
import { PhotoUpload } from "@/components/body/photo-upload";
import { PhotoComparer } from "@/components/body/photo-compare";
import { deleteProgressPhoto } from "../photo-actions";

export const metadata = { title: "Progress photos" };

type Photo = { id: string; taken_on: string; pose: "front" | "side" | "back"; path: string; weight_kg: number | null };

export default async function PhotosPage() {
  const session = await getSession();
  const t = await getT(session);
  if (session.subject.user_id !== session.userId) {
    return <EmptyState title={t("Progress photos are private")}>{t("Each person's photos are only ever visible to them, even when Body is shared.")}</EmptyState>;
  }
  const today = todayIn(session.profile.timezone);
  const lang = `${session.profile.language ?? "en"}-IN`;
  const [{ data }, { data: lastW }] = await Promise.all([
    session.supabase.from("progress_photos").select("id, taken_on, pose, path, weight_kg").eq("owner_id", session.userId).order("taken_on", { ascending: false }).limit(240),
    session.supabase.from("body_metrics").select("weight_kg").eq("owner_id", session.userId).not("weight_kg", "is", null).order("measured_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const photos = (data ?? []) as Photo[];
  const signed = photos.length ? ((await session.supabase.storage.from("body-photos").createSignedUrls(photos.map((p) => p.path), 3600)).data ?? []) : [];
  const url = new Map(signed.filter((s) => s.signedUrl && s.path).map((s) => [s.path as string, s.signedUrl as string]));
  const fmt = (d: string) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const label = (p: Photo) => `${fmt(p.taken_on)}${p.weight_kg ? ` · ${Number(p.weight_kg)} kg` : ""}`;
  const pairs = (["front", "side", "back"] as const).map((pose) => {
    const list = photos.filter((p) => p.pose === pose && url.has(p.path));
    return list.length >= 2 ? { pose, shots: list.map((p) => ({ id: p.id, url: url.get(p.path)!, label: label(p), date: p.taken_on, weight: p.weight_kg != null ? Number(p.weight_kg) : null })) } : null;
  }).filter(Boolean) as { pose: "front" | "side" | "back"; shots: { id: string; url: string; label: string; date: string; weight: number | null }[] }[];
  const months = [...new Set(photos.map((p) => p.taken_on.slice(0, 7)))];
  const monthName = (m: string) => new Intl.DateTimeFormat(lang, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T12:00:00Z`));
  const POSE = { front: t("Front"), side: t("Side"), back: t("Back") };

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-[13px]"><Lock className="size-4 shrink-0" aria-hidden /> {t("Only you can see these: not your partner, even with Body shared, and never the AI coach.")}</p>
      <Card tone="lilac">
        <h2 className="mb-2.5 text-[13px] font-semibold">{t("Add a photo")}</h2>
        <PhotoUpload today={today} lastWeight={lastW?.weight_kg ? Number(lastW.weight_kg) : null} />
        <p className="mt-2 text-[12px] text-fg-muted">{t("Same spot, same light, same time of day, once a month: the changes show up best that way.")}</p>
      </Card>

      {pairs.map((p) => (
        <Card key={p.pose} className="space-y-2">
          <h2 className="text-[13px] font-semibold">{t("Compare {pose}", { pose: POSE[p.pose].toLowerCase() })}</h2>
          <PhotoComparer shots={p.shots} />
        </Card>
      ))}

      {photos.length === 0 ? (
        <EmptyState title={t("Your first progress photo")}>{t("Weight doesn't show recomposition well; photos do. Take one front, side and back today, then once a month.")}</EmptyState>
      ) : (
        months.map((m) => (
          <section key={m} className="space-y-2">
            <h2 className="px-1 text-[13px] font-semibold uppercase tracking-[0.06em] text-fg-muted">{monthName(m)}</h2>
            <ul className="grid grid-cols-3 gap-2">
              {photos.filter((p) => p.taken_on.startsWith(m) && url.has(p.path)).map((p) => (
                <li key={p.id} className="relative overflow-hidden rounded-2xl bg-surface-2 [animation:pop_.35s_ease-out_both]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url.get(p.path)} alt={`${POSE[p.pose]}, ${label(p)}`} className="aspect-[3/4] w-full object-cover" loading="lazy" />
                  <span className="absolute bottom-1 left-1 rounded-full bg-black/55 px-1.5 text-[11px] font-medium text-white">{POSE[p.pose]} · {p.taken_on.slice(8)}</span>
                  <form action={deleteProgressPhoto.bind(null, p.id)} className="absolute right-1 top-1">
                    <button className="grid size-6 place-items-center rounded-full bg-black/55 text-[12px] text-white" aria-label={t("Delete photo")}>✕</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
