import { getSession } from "@/lib/session";
import { Card, EmptyState, Section, buttonClass } from "@/components/ui";
import { foodEmoji } from "@/modules/food/emoji";
import type { DiningDish, DiningOrder, DiningPlace } from "@/lib/types";
import { formatDate } from "@/modules/medical/meta";
import { AddDishForm, AddPlaceForm, LogOrderForm, WhatToOrder } from "./client";
import { PlaceMenu } from "./place-menu";
import { BulkImport } from "./bulk-import";
import { MenuGrabber } from "./menu-grabber";
import { deletePlace, toggleFavoritePlace, updateOrder, updatePlace } from "./actions";
import { EditRecord } from "@/components/edit-record";
import { ActionForm } from "@/components/action-form";

export const metadata = { title: "Takeout & dining" };

export default async function DiningPage() {
  const session = await getSession();
  const [{ data: p }, { data: d }, { data: o }] = await Promise.all([
    session.supabase.from("dining_places").select("*").eq("household_id", session.household.id).order("favorite", { ascending: false }).order("name"),
    session.supabase.from("dining_dishes").select("*").eq("household_id", session.household.id).order("section", { ascending: true, nullsFirst: false }).order("name"),
    session.supabase.from("dining_orders").select("*").eq("household_id", session.household.id).order("ordered_on", { ascending: false }).limit(15),
  ]);
  const places = (p ?? []) as DiningPlace[];
  const dishes = (d ?? []) as DiningDish[];
  const orders = (o ?? []) as DiningOrder[];
  const members = session.members.map((m) => ({ id: m.user_id, name: m.display_name }));
  const canLog = session.isModuleEnabled("food_diary");
  const placeRefs = places.map((x) => ({ id: x.id, name: x.name }));
  const dishRefs = dishes.map((x) => ({ id: x.id, name: x.name, place_id: x.place_id }));

  return (
    <div className="space-y-4">
      {places.length ? (
        <WhatToOrder members={members} me={session.userId} defaultUseHealth={session.profile.ai_use_medical_history} canLog={canLog} places={placeRefs} dishes={dishRefs} />
      ) : null}
      <BulkImport savedNames={places.map((x) => x.name)} defaultOpen={places.length === 0} />
      <MenuGrabber />
      <AddPlaceForm />
      {places.length === 0 ? (
        <EmptyState title="No places yet">The quickest start: screenshots of your Swiggy or Zomato order history above. Then open any place → Import menu → Find menu online.</EmptyState>
      ) : (
        <Section title={`Your places · ${places.length}`}>
        <ul className="space-y-3">
          {places.map((pl) => {
            const list = dishes.filter((x) => x.place_id === pl.id);
            return (
              <li key={pl.id}>
                <Card tone="lilac" className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-surface-2 text-[22px]" aria-hidden>{foodEmoji(`${pl.cuisine ?? ""} ${pl.name}`)}</span>
                      <div className="min-w-0">
                      <p className="font-medium">{pl.favorite ? <span className="text-sun">★ </span> : ""}{pl.name}</p>
                      <p className="text-xs text-fg-muted">{[pl.cuisine, pl.area, pl.mode.replace("_", "-"), pl.order_via].filter(Boolean).join(" · ")}</p>
                      {pl.notes ? <p className="text-xs text-fg-muted">{pl.notes}</p> : null}
                      <p className="text-[11px] text-fg-muted">{list.length ? `${list.length} dish${list.length === 1 ? "" : "es"} saved` : "No menu yet"}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1">
                      <EditRecord
                        fields={[
                          { name: "name", label: "Place", type: "text", maxLength: 120 },
                          { name: "cuisine", label: "Cuisine", type: "text", maxLength: 60 },
                          { name: "area", label: "Area", type: "text", maxLength: 80 },
                          { name: "mode", label: "How", type: "select", options: [{ value: "delivery", label: "Delivery" }, { value: "dine_in", label: "Dine-in" }, { value: "both", label: "Both" }] },
                          { name: "order_via", label: "Order via", type: "text", maxLength: 40 },
                          { name: "notes", label: "Notes", type: "textarea", maxLength: 500 },
                        ]}
                        values={{ name: pl.name, cuisine: pl.cuisine, area: pl.area, mode: pl.mode, order_via: pl.order_via, notes: pl.notes }}
                        onSave={updatePlace.bind(null, pl.id)}
                      />
                      <ActionForm action={toggleFavoritePlace.bind(null, pl.id, !pl.favorite)}>
                        <button className={buttonClass("ghost", "sm")} aria-label={pl.favorite ? "Unfavourite" : "Favourite"}>{pl.favorite ? "★" : "☆"}</button>
                      </ActionForm>
                      <ActionForm action={deletePlace.bind(null, pl.id)}>
                        <button className={buttonClass("ghost", "sm")} aria-label={`Delete ${pl.name}`}>✕</button>
                      </ActionForm>
                    </div>
                  </div>
                  <PlaceMenu placeId={pl.id} placeName={pl.name} dishes={list} members={members} me={session.userId} canLog={canLog} />
                  <details>
                    <summary className="cursor-pointer text-sm text-accent">✨ Suggest from here</summary>
                    <div className="mt-2">
                      <WhatToOrder members={members} me={session.userId} defaultUseHealth={session.profile.ai_use_medical_history} canLog={canLog} places={placeRefs} dishes={dishRefs} placeId={pl.id} />
                    </div>
                  </details>
                  <details>
                    <summary className="cursor-pointer text-sm text-fg-muted">+ Add a dish by hand</summary>
                    <div className="mt-2"><AddDishForm placeId={pl.id} members={members} /></div>
                  </details>
                </Card>
              </li>
            );
          })}
        </ul>
        </Section>
      )}

      {places.length ? (
        <Section title="Orders">
        <Card className="space-y-3">
          <LogOrderForm places={places.map((x) => ({ id: x.id, name: x.name }))} />
          {orders.length ? (
            <ul className="divide-y divide-border text-sm">
              {orders.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <span>{x.items} <span className="text-fg-muted">· {places.find((pl) => pl.id === x.place_id)?.name ?? "elsewhere"}</span>{x.rating ? ` · ${"★".repeat(x.rating)}` : ""}</span>
                  <span className="flex shrink-0 items-center gap-1 text-fg-muted">
                    {formatDate(x.ordered_on)}{x.total != null ? ` · ₹${x.total}` : ""}
                    <EditRecord
                      fields={[
                        { name: "items", label: "What was ordered", type: "textarea", maxLength: 500 },
                        { name: "place_id", label: "From", type: "select", allowEmpty: true, options: places.map((pl) => ({ value: pl.id, label: pl.name })) },
                        { name: "ordered_on", label: "Date", type: "date" },
                        { name: "total", label: "Total (₹)", type: "number", min: 0 },
                        { name: "rating", label: "Rating (1–5)", type: "number", min: 1, max: 5, step: 1 },
                        { name: "notes", label: "Notes", type: "textarea", maxLength: 300 },
                      ]}
                      values={{ items: x.items, place_id: x.place_id, ordered_on: x.ordered_on, total: x.total, rating: x.rating, notes: x.notes }}
                      onSave={updateOrder.bind(null, x.id)}
                    />
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
        </Section>
      ) : null}
    </div>
  );
}
