"use client";

import { useState, type ReactNode } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/components/toaster";
import type { ActionResult, MedicalEvent } from "@/lib/types";
import { AddEventForm } from "./add-event-form";
import { deleteMedicalEvent } from "./actions";
import { ItemMenu } from "@/components/item-menu";
import { Sheet } from "@/components/sheet";
import { useT } from "@/lib/i18n/client";
import { useSafeTransition } from "@/lib/use-safe";

/** One delete row for an item menu: asks once, in place, before deleting. */
export function MenuDelete({ what, onDelete }: { what: string; onDelete: () => Promise<ActionResult> }) {
  const { toast } = useToast();
  const t = useT();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useSafeTransition();
  if (!confirm) {
    return (
      <button type="button" data-keep-open onClick={() => setConfirm(true)} className="!text-danger">
        <Trash2 className="size-4" aria-hidden /> {t("Delete")}
      </button>
    );
  }
  return (
    <div className="space-y-1 rounded-xl bg-danger-soft p-2" data-keep-open>
      <p className="px-1 text-[13px]">{t("Delete {what}?", { what })}</p>
      <button
        type="button"
        data-keep-open
        disabled={pending}
        className="!justify-center !bg-danger !font-semibold !text-white"
        onClick={() =>
          start(async () => {
            const r = await onDelete();
            if (r.error) toast(r.error, { tone: "error" });
            else toast(r.message ?? t("Deleted."));
          })
        }
      >
        {pending ? "…" : t("Yes, delete")}
      </button>
      <button type="button" data-keep-open onClick={() => setConfirm(false)} className="!justify-center">{t("Cancel")}</button>
    </div>
  );
}

/** A timeline entry's actions behind ⋯: Edit (in a sheet), the page's own rows (AI, end), Delete. */
export function EventActions({
  event,
  ownerId,
  relatable,
  canDelete,
  children,
}: {
  event: MedicalEvent;
  ownerId: string;
  relatable: { id: string; label: string }[];
  canDelete: boolean;
  children?: ReactNode;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  return (
    <>
      <ItemMenu label={event.title}>
        <button type="button" onClick={() => setEditing(true)}><Pencil className="size-4" aria-hidden /> {t("Edit")}</button>
        {children}
        {canDelete ? <MenuDelete what={`“${event.title}”`} onDelete={() => deleteMedicalEvent(event.id, ownerId)} /> : null}
      </ItemMenu>
      <Sheet open={editing} onClose={() => setEditing(false)} title={t("Edit {what}", { what: event.title })}>
        <AddEventForm ownerId={ownerId} relatable={relatable} event={event} onDone={() => setEditing(false)} bare />
      </Sheet>
    </>
  );
}
