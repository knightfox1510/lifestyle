import { NextResponse } from "next/server";
import { strToU8, zipSync } from "fflate";
import { toCsv } from "@/lib/csv";
import { getSession } from "@/lib/session";

// Tables holding personal data, by the column that identifies the person.
const PERSONAL: [string, "owner_id" | "user_id"][] = [
  ["medical_profiles", "owner_id"], ["medical_events", "owner_id"], ["medical_documents", "owner_id"], ["lab_results", "owner_id"],
  ["medicines", "owner_id"], ["medicine_doses", "owner_id"], ["supplements", "owner_id"], ["supplement_logs", "owner_id"],
  ["bladder_events", "owner_id"], ["fluid_intake", "owner_id"], ["pelvic_floor_sessions", "owner_id"], ["daily_checkins", "owner_id"],
  ["habits", "owner_id"], ["habit_logs", "owner_id"], ["nutrition_goals", "owner_id"], ["food_entries", "owner_id"],
  ["body_metrics", "owner_id"], ["body_goals", "owner_id"], ["fitness_classes", "owner_id"], ["workout_logs", "owner_id"],
  ["documents", "owner_id"], ["gift_ideas", "owner_id"], ["wearable_daily", "owner_id"], ["goals", "owner_id"], ["tasks", "owner_id"], ["focus_sessions", "owner_id"], ["journal_entries", "owner_id"], ["weekly_reflections", "owner_id"],
  ["jars", "owner_id"], ["library_items", "owner_id"],
  ["coach_reports", "owner_id"], ["cycle_days", "owner_id"], ["cycle_settings", "owner_id"], ["day_closes", "owner_id"], ["fitness_goals", "owner_id"], ["private_logs", "owner_id"],
  ["progress_photos", "owner_id"], ["quiet_periods", "owner_id"], ["routines", "owner_id"], ["routine_runs", "owner_id"], ["strength_sets", "owner_id"],
  ["motivation", "owner_id"], ["weekly_promises", "owner_id"],
  ["milestones", "user_id"], ["share_access_log", "owner_id"],
  ["notification_prefs", "user_id"], ["digests", "user_id"], ["user_widgets", "user_id"], ["module_shares", "owner_id"], ["ai_usage", "user_id"],
];
// Household-shared tables (exported for the active household).
const HOUSEHOLD = [
  "grocery_items", "pantry_items", "recipes", "meal_plan", "dependents", "child_logs", "vaccinations", "growth_records",
  "maintenance_tasks", "maintenance_log", "subscriptions", "watchlist_items", "watch_progress", "dining_places", "dining_dishes",
  "dining_orders", "trips", "trip_items", "trip_packing", "packing_templates", "occasions", "chores", "chore_log",
  "custom_foods", "meal_templates", "food_aliases", "cheers",
];

/** Downloads everything the signed-in user owns (plus their household's shared lists) as JSON. */
export async function GET(request: Request) {
  const asSheets = new URL(request.url).searchParams.get("format") === "csv";
  const session = await getSession();
  const db = session.supabase;
  const personal: Record<string, unknown[]> = {};
  const household: Record<string, unknown[]> = {};

  await Promise.all([
    ...PERSONAL.map(async ([table, col]) => {
      const { data } = await db.from(table).select("*").eq(col, session.userId).limit(50000);
      personal[table] = data ?? [];
    }),
    ...HOUSEHOLD.map(async (table) => {
      const { data } = await db.from(table).select("*").eq("household_id", session.household.id).limit(50000);
      household[table] = data ?? [];
    }),
  ]);

  // Steps belong to a goal rather than a person, so they're fetched by their goals.
  const goalIds = ((personal.goals ?? []) as { id: string }[]).map((g) => g.id);
  personal.goal_milestones = goalIds.length ? ((await db.from("goal_milestones").select("*").in("goal_id", goalIds).limit(50000)).data ?? []) : [];

  // Jar entries belong to a jar, so they too are fetched by their jars.
  const jarIds = ((personal.jars ?? []) as { id: string }[]).map((j) => j.id);
  personal.jar_entries = jarIds.length ? ((await db.from("jar_entries").select("*").in("jar_id", jarIds).limit(50000)).data ?? []) : [];

  // Uploaded medical files: time-limited links (24 h) instead of embedding the files.
  const docs = (personal.medical_documents ?? []) as { id: string; title: string; storage_path: string }[];
  const files = await Promise.all(
    docs.map(async (d) => {
      const { data } = await db.storage.from("medical-documents").createSignedUrl(d.storage_path, 86400);
      return { id: d.id, title: d.title, download_url_valid_24h: data?.signedUrl ?? null };
    }),
  );

  // Progress photos: the same 24-hour links.
  const photoRows = (personal.progress_photos ?? []) as { id: string; taken_on: string; path: string }[];
  const photoLinks = photoRows.length ? ((await db.storage.from("body-photos").createSignedUrls(photoRows.map((p) => p.path), 86400)).data ?? []) : [];
  const photos = photoRows.map((p, i) => ({ id: p.id, taken_on: p.taken_on, download_url_valid_24h: photoLinks[i]?.signedUrl ?? null }));

  const date = new Date().toISOString().slice(0, 10);
  if (asSheets) {
    // One spreadsheet (CSV) per list, in a zip: opens in Excel, Google Sheets or Numbers.
    const entries: Record<string, Uint8Array> = {
      "README.txt": strToU8(`Daybeat export for ${session.email ?? session.me.display_name}, ${date}.\nEach file is one list. "mine" is what you recorded; "household" is what your household shares.\nLinks to medical files and progress photos work for 24 hours.\n`),
    };
    for (const [t, rows] of Object.entries(personal)) if (rows.length) entries[`mine/${t}.csv`] = strToU8(toCsv(rows as Record<string, unknown>[]));
    for (const [t, rows] of Object.entries(household)) if (rows.length) entries[`household/${t}.csv`] = strToU8(toCsv(rows as Record<string, unknown>[]));
    if (files.length) entries["mine/medical_file_links.csv"] = strToU8(toCsv(files));
    if (photos.length) entries["mine/progress_photo_links.csv"] = strToU8(toCsv(photos));
    return new NextResponse(Buffer.from(zipSync(entries, { level: 6 })), {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="hearth-export-${date}.zip"`, "Cache-Control": "no-store" },
    });
  }

  const body = {
    exported_at: new Date().toISOString(),
    app: "Daybeat",
    user: { id: session.userId, email: session.email, profile: session.profile },
    household: { id: session.household.id, name: session.household.name, members: session.members },
    personal,
    household_data: household,
    medical_files: files,
    progress_photos: photos,
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="hearth-export-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
