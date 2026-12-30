"use client";


import { useRouter } from "next/navigation";
import { Badge, cx } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";
import { MyFeatureToggle } from "./toggle";
import { setModuleEnabled } from "../actions";
import { useSafeTransition } from "@/lib/use-safe";

/**
 * One feature, both choices in one place: the switch is "on my menus"; under it, turning it off (or on) for the
 * whole household. A feature off for everyone is shown muted, with "Turn on for everyone".
 */
export function FeatureRow({ moduleKey, icon, name, description, sensitive, household, mine }: { moduleKey: string; icon: React.ReactNode; name: string; description: string; sensitive: boolean; household: boolean; mine: boolean }) {
  const t = useT();
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const setHousehold = (on: boolean) => start(async () => {
    await setModuleEnabled(moduleKey, on);
    toast(on ? t("{name} is on for everyone", { name }) : t("{name} is off for everyone", { name }), { kind: "save", undo: () => setModuleEnabled(moduleKey, !on).then(() => router.refresh()) });
    router.refresh();
  });
  return (
    <li className={cx("flex items-start justify-between gap-3 px-4 py-3", !household && "opacity-70")}>
      <span className="flex min-w-0 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-2">{icon}</span>
        <span className="min-w-0">
          <span className="block text-sm font-medium">{name} {sensitive ? <Badge>{t("private by default")}</Badge> : null}</span>
          <span className="block text-xs text-fg-muted">{description}</span>
          <button type="button" disabled={pending} onClick={() => setHousehold(!household)} className="mt-1 text-xs font-medium text-accent underline-offset-2 hover:underline">
            {household ? t("Turn off for everyone") : t("Off for everyone · turn on")}
          </button>
        </span>
      </span>
      {household ? <MyFeatureToggle moduleKey={moduleKey} on={mine} label={t("{name} on my menus", { name })} /> : null}
    </li>
  );
}
