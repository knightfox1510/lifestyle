"use server";

import type { ActionResult } from "@/lib/types";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { DEFAULT_WIDGETS, WIDGET_BY_KEY } from "@/modules/widgets";
import type { UserWidget, WidgetSize } from "@/lib/types";

async function load() {
  const session = await getSession();
  const { data } = await session.supabase.from("user_widgets").select("*").eq("user_id", session.userId).order("position");
  let widgets = (data ?? []) as UserWidget[];
  if (widgets.length === 0) {
    // First customisation: materialise the defaults so they can be edited.
    const { data: created } = await session.supabase
      .from("user_widgets")
      .insert(DEFAULT_WIDGETS.map((key, i) => ({ widget_key: key, position: i, size: WIDGET_BY_KEY[key].defaultSize })))
      .select("*");
    widgets = ((created ?? []) as UserWidget[]).sort((a, b) => a.position - b.position);
  }
  return { session, widgets };
}

function done() {
  revalidatePath("/");
  revalidatePath("/customize");
}

export async function addWidget(key: string): Promise<ActionResult> {
  if (!WIDGET_BY_KEY[key]) return { error: "Unknown widget." };
  const { session, widgets } = await load();
  if (widgets.some((w) => w.widget_key === key)) return { ok: true };
  const { error } = await session.supabase.from("user_widgets").insert({
    widget_key: key,
    position: widgets.length,
    size: WIDGET_BY_KEY[key].defaultSize,
  });
  if (error) return { error: "Couldn't save that. Try again." };
  done();
  return { ok: true };
}

export async function removeWidget(key: string): Promise<ActionResult> {
  const { session } = await load();
  const { error } = await session.supabase.from("user_widgets").delete().eq("user_id", session.userId).eq("widget_key", key);
  if (error) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  done();
  return { ok: true };
}

export async function moveWidget(key: string, direction: -1 | 1) {
  const { session, widgets } = await load();
  const i = widgets.findIndex((w) => w.widget_key === key);
  const j = i + direction;
  if (i < 0 || j < 0 || j >= widgets.length) return;
  await Promise.all([
    session.supabase.from("user_widgets").update({ position: j }).eq("id", widgets[i].id),
    session.supabase.from("user_widgets").update({ position: i }).eq("id", widgets[j].id),
  ]);
  done();
}

export async function resizeWidget(key: string, size: WidgetSize): Promise<ActionResult> {
  if (!["sm", "md", "lg"].includes(size)) return { error: "Unknown size." };
  const { session } = await load();
  const { error } = await session.supabase.from("user_widgets").update({ size }).eq("user_id", session.userId).eq("widget_key", key);
  if (error) return { error: "Couldn't save that. Try again." };
  done();
  return { ok: true };
}

export async function resetWidgets(): Promise<ActionResult> {
  const session = await getSession();
  const { error } = await session.supabase.from("user_widgets").delete().eq("user_id", session.userId);
  if (error) return { error: "Couldn't delete it. It may already be gone: refresh the page." };
  done();
  return { ok: true };
}
