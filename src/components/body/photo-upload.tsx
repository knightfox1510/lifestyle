"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/compress-image";
import { addProgressPhoto } from "@/app/(app)/body/photo-actions";
import { Field, Input, Select, buttonClass, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { useSafeTransition } from "@/lib/use-safe";

/** Take or pick a progress photo: it's shrunk on the phone, stored in your private folder and only you can see it. */
export function PhotoUpload({ today, lastWeight }: { today: string; lastWeight: number | null }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [pose, setPose] = useState<"front" | "side" | "back">("front");
  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState(lastWeight ? String(lastWeight) : "");
  const [pending, start] = useSafeTransition();
  const upload = (file: File) =>
    start(async () => {
      try {
        const db = createClient();
        const { data: u } = await db.auth.getUser();
        if (!u.user) return toast(t("Sign in again to add a photo."), { tone: "error" });
        const small = await compressImage(file, 1280, 0.8, { alwaysJpeg: true });
        // A format the browser can't read (some HEIC photos outside Safari) can't be turned into a JPEG.
        if (small.type !== "image/jpeg") return toast(t("This photo's format isn't supported here. Take it with the camera, or pick a JPEG."), { tone: "error" });
        const path = `${u.user.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await db.storage.from("body-photos").upload(path, small, { contentType: "image/jpeg" });
        if (error) return toast(t("The photo didn't upload. Try again."), { tone: "error" });
        const r = await addProgressPhoto({ path, taken_on: date, pose, weight_kg: weight, note: null });
        if (r.error) return toast(r.error, { tone: "error" });
        toast(t("Photo saved. Only you can see it."));
        router.refresh();
      } catch {
        toast(t("The photo didn't upload. Try again."), { tone: "error" });
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2.5">
        <Field label={t("Pose")}>
          <Select value={pose} onChange={(e) => setPose(e.target.value as typeof pose)}>
            <option value="front">{t("Front")}</option>
            <option value="side">{t("Side")}</option>
            <option value="back">{t("Back")}</option>
          </Select>
        </Field>
        <Field label={t("Date")}>
          <Input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={t("Weight (kg)")}>
          <Input type="number" step="0.1" min={20} max={350} value={weight} onChange={(e) => setWeight(e.target.value)} />
        </Field>
      </div>
      <input ref={input} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      <button type="button" disabled={pending} onClick={() => input.current?.click()} className={cx(buttonClass("primary"), "w-full")}>
        <Camera className="size-4" aria-hidden /> {pending ? t("Saving…") : t("Take or choose a photo")}
      </button>
    </div>
  );
}
