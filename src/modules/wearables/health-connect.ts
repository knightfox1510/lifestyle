/**
 * Reads a Health Connect export (the .db inside the .zip that Android's
 * "Export data" / scheduled export writes) into per-day wearable numbers.
 *
 * Works against any SQLite handle through `query(sql) → rows`, so the same
 * code runs in the browser (manual upload) and on the server (daily sync).
 * It looks up the tables and columns that are actually there instead of
 * assuming one version of the schema, and reports what it found.
 *
 * Health Connect keeps raw records from every app, so the phone and a band
 * can both have written steps for the same hours. Per day we take the app
 * with the most (not the sum), which is what Health Connect itself shows.
 */

/** Runs SQL and yields rows (an iterator, so millions of heart-rate samples needn't sit in memory at once). */
export type Query = (sql: string) => Iterable<Record<string, unknown>>;

export type HcDay = {
  day: string;
  steps?: number;
  resting_hr?: number;
  avg_hr?: number;
  sleep_minutes?: number;
  deep_sleep_minutes?: number;
  /** Daytime naps, kept out of the night's sleep; when the longest one began (HH:MM). */
  nap_minutes?: number;
  nap_at?: string;
  active_minutes?: number;
  calories_burned?: number;
  hrv_ms?: number;
};
export type HcWeight = { day: string; at: string; weight_kg: number };
/** One workout session (gym, walk, run…) as a band or phone recorded it. */
export type HcSession = { day: string; start: number; minutes: number; type: number; kind: HcWorkoutKind; /** The app's own name for it ("Outdoor walking"), when it gave one. */ title?: string | null; /** Steps during the session, when known. */ steps?: number | null };
export type HcSummary = { days: HcDay[]; weights: HcWeight[]; sessions: HcSession[]; found: string[]; missing: string[]; tables: string[] };

export type HcWorkoutKind = "gym" | "yoga" | "pilates" | "swim" | "run" | "walk" | "cycle" | "dance" | "sport" | "class" | "other";

/** Health Connect's ExerciseSessionRecord exercise types → Daybeat workout kinds. */
const EXERCISE_KIND: Record<number, HcWorkoutKind> = {
  10: "gym", 13: "gym", 25: "gym", 36: "gym", 54: "gym", 68: "gym", 69: "gym", 70: "gym", 81: "gym",
  83: "yoga", 71: "yoga",
  48: "pilates",
  73: "swim", 74: "swim",
  56: "run", 57: "run",
  79: "walk", 37: "walk",
  8: "cycle", 9: "cycle",
  16: "dance",
  2: "sport", 4: "sport", 5: "sport", 11: "sport", 14: "sport", 27: "sport", 28: "sport", 29: "sport", 32: "sport", 35: "sport", 44: "sport", 50: "sport", 55: "sport", 64: "sport", 65: "sport", 66: "sport", 75: "sport", 76: "sport", 78: "sport", 80: "sport",
  26: "class",
};
export const exerciseKind = (type: number): HcWorkoutKind => EXERCISE_KIND[type] ?? "other";

/** Readable name for a session's exercise type ("Strength training", "Badminton"…), for the workout's title. */
const EXERCISE_NAME: Record<number, string> = {
  2: "Badminton", 5: "Basketball", 8: "Cycling", 9: "Exercise bike", 10: "Boot camp", 11: "Boxing", 13: "Calisthenics", 14: "Cricket", 16: "Dancing", 25: "Elliptical", 26: "Exercise class", 36: "HIIT", 37: "Hiking", 44: "Martial arts", 48: "Pilates", 54: "Rowing machine", 56: "Running", 57: "Treadmill run", 64: "Football", 66: "Squash", 68: "Stair climbing", 69: "Stair climber", 70: "Strength training", 71: "Stretching", 73: "Open-water swim", 74: "Pool swim", 75: "Table tennis", 76: "Tennis", 78: "Volleyball", 79: "Walking", 81: "Weightlifting", 83: "Yoga",
};
export const exerciseName = (type: number) => EXERCISE_NAME[type] ?? "Workout";

/** A workout's kind from its own title ("Outdoor walking", "Badminton", "Indoor cycling"). Null when it says nothing useful. */
const TITLE_KIND: [RegExp, HcWorkoutKind, string][] = [
  [/\b(walk|walking|hike|hiking|trek)/i, "walk", "Walking"],
  [/\b(run|running|jog|jogging|treadmill)/i, "run", "Running"],
  [/\b(cycl|bike|biking|spinning)/i, "cycle", "Cycling"],
  [/\b(swim)/i, "swim", "Swimming"],
  [/\b(yoga|stretch)/i, "yoga", "Yoga"],
  [/\bpilates/i, "pilates", "Pilates"],
  [/\b(strength|weight|gym|lifting|hiit|functional|core|crossfit|calisthenics)/i, "gym", "Strength training"],
  [/\b(dance|dancing|zumba)/i, "dance", "Dancing"],
  [/\b(badminton|cricket|football|soccer|tennis|squash|basketball|volleyball|table tennis|pickleball|boxing|martial)/i, "sport", ""],
  [/\b(elliptical|rowing|stair|climb)/i, "gym", ""],
];
export function kindFromTitle(title: string | null | undefined): { kind: HcWorkoutKind; name: string } | null {
  const t = (title ?? "").trim();
  if (!t) return null;
  for (const [re, kind, name] of TITLE_KIND) if (re.test(t)) return { kind, name: name || t.slice(0, 60) };
  return null;
}

/**
 * What a session was: the exercise type when it's a specific one; else its own title; else, from the steps taken
 * during it, a walk (about 60–140 steps a minute) or a run (more); else a plain workout. Zepp writes many sessions as
 * Health Connect's generic "other workout", so the title and steps carry what the type doesn't.
 */
export function classifySession(s: { type: number; title?: string | null; steps?: number | null; minutes: number }): { kind: HcWorkoutKind; title: string } {
  const known = EXERCISE_KIND[s.type];
  if (known) return { kind: known, title: exerciseName(s.type) };
  const byTitle = kindFromTitle(s.title);
  if (byTitle) return { kind: byTitle.kind, title: byTitle.name };
  const cadence = s.steps != null && s.minutes > 0 ? s.steps / s.minutes : null;
  if (cadence !== null && cadence >= 140) return { kind: "run", title: "Running" };
  if (cadence !== null && cadence >= 60) return { kind: "walk", title: "Walking" };
  return { kind: "other", title: s.title?.trim().slice(0, 60) || "Workout" };
}

/** Sessions shorter than this (auto-detected strolls) aren't counted as workouts. */
export const MIN_SESSION_MINUTES = 10;

const MIN = 60_000;

/** Local calendar day of an epoch-ms time, using the record's own zone offset (seconds) when stored, else `tz`. */
const formatters = new Map<string, Intl.DateTimeFormat>();
function dayOf(ms: number, offsetSec: number | null | undefined, tz: string) {
  if (offsetSec != null && Number.isFinite(Number(offsetSec))) return new Date(ms + Number(offsetSec) * 1000).toISOString().slice(0, 10);
  let f = formatters.get(tz);
  if (!f) formatters.set(tz, (f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })));
  return f.format(new Date(ms));
}

/** Local clock time (HH:MM) of an epoch-ms time, by the record's own offset when stored, else `tz`. */
const clocks = new Map<string, Intl.DateTimeFormat>();
export function clockOf(ms: number, offsetSec: number | null | undefined, tz: string) {
  if (offsetSec != null && Number.isFinite(Number(offsetSec))) return new Date(ms + Number(offsetSec) * 1000).toISOString().slice(11, 16);
  let f = clocks.get(tz);
  if (!f) clocks.set(tz, (f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false })));
  return f.format(new Date(ms)).replace(/^24/, "00");
}

/** A nap: under 3 hours, ending between 10 am and 8 pm local time. Kept apart from the night's sleep. */
export function isNap(startMs: number, endMs: number, endClock: string) {
  const h = Number(endClock.slice(0, 2));
  return endMs - startMs < 180 * MIN && h >= 10 && h < 20;
}

export function summarizeHealthConnect(query: Query, tz: string, opts: { sinceDay?: string } = {}): HcSummary {
  const tables = Array.from(query("SELECT name FROM sqlite_master WHERE type = 'table'"), (r) => String(r.name));
  const cols = (t: string) => new Set(Array.from(query(`PRAGMA table_info("${t.replace(/"/g, "")}")`), (r) => String(r.name)));
  const find = (re: RegExp) => tables.find((t) => re.test(t));
  const pick = (c: Set<string>, ...names: string[]) => names.find((n) => c.has(n)) ?? null;
  const since = opts.sinceDay ?? "0000-00-00";
  // Only rows from (a day before) `sinceDay` are read; the day check below is exact.
  const cutoff = opts.sinceDay ? Date.parse(`${opts.sinceDay}T00:00:00Z`) - 2 * 864e5 : null;
  const after = (col: string) => (cutoff == null ? "" : ` WHERE "${col}" >= ${cutoff}`);
  const days = new Map<string, HcDay>();
  const sessions: HcSession[] = [];
  const get = (d: string) => days.get(d) ?? (days.set(d, { day: d }), days.get(d)!);
  const found: string[] = [];
  const missing: string[] = [];
  const num = (v: unknown) => (v == null ? null : Number(v));

  /** Sums a per-record value per day and per app, then keeps the biggest app per day. */
  const perDayMaxApp = (table: string, valueCol: string, timeCol: string, offCol: string | null, appCol: string | null) => {
    const rows = query(`SELECT "${valueCol}" AS v, "${timeCol}" AS t${offCol ? `, "${offCol}" AS o` : ""}${appCol ? `, "${appCol}" AS a` : ""} FROM "${table}"${after(timeCol)}`);
    const byDay = new Map<string, Map<string, number>>();
    for (const r of rows) {
      const t = num(r.t);
      const v = num(r.v);
      if (t == null || v == null || !Number.isFinite(v)) continue;
      const d = dayOf(t, num(r.o), tz);
      if (d < since) continue;
      const apps = byDay.get(d) ?? new Map<string, number>();
      const a = String(r.a ?? "");
      apps.set(a, (apps.get(a) ?? 0) + v);
      byDay.set(d, apps);
    }
    return new Map([...byDay].map(([d, apps]) => [d, Math.max(...apps.values())]));
  };

  // Steps.
  const st = find(/^steps_record/);
  if (st) {
    const c = cols(st);
    const v = pick(c, "count", "steps");
    const t = pick(c, "start_time", "time");
    if (v && t) {
      for (const [d, n] of perDayMaxApp(st, v, t, pick(c, "start_zone_offset", "zone_offset"), pick(c, "app_info_id", "app_id"))) if (n > 0) get(d).steps = Math.round(n);
      found.push("steps");
    }
  } else missing.push("steps");

  // Calories burned (total). Health Connect stores energy in small calories; switch to kcal when the numbers say so.
  const cal = find(/^total_calories_burned_record/) ?? find(/^active_calories_burned_record/);
  if (cal) {
    const c = cols(cal);
    const v = pick(c, "energy", "calories", "energy_kcal");
    const t = pick(c, "start_time", "time");
    if (v && t) {
      const sums = perDayMaxApp(cal, v, t, pick(c, "start_zone_offset", "zone_offset"), pick(c, "app_info_id", "app_id"));
      const vals = [...sums.values()].sort((a, b) => a - b);
      const median = vals[Math.floor(vals.length / 2)] ?? 0;
      const scale = median > 20000 ? 1 / 1000 : 1;
      for (const [d, n] of sums) if (n * scale > 0 && n * scale <= 20000) get(d).calories_burned = Math.round(n * scale);
      found.push("calories burned");
    }
  } else missing.push("calories burned");

  // Heart rate: average of all samples that day.
  const hrSeries = find(/^heart_rate_record_series/) ?? find(/^heart_rate_series/);
  if (hrSeries) {
    const c = cols(hrSeries);
    const v = pick(c, "beats_per_minute", "bpm");
    const t = pick(c, "epoch_millis", "time", "sample_time");
    if (v && t) {
      const acc = new Map<string, { s: number; n: number }>();
      // A band writes a sample every minute or so (millions of rows), so SQLite adds them up per
      // 15 minutes (every time zone's offset is a multiple of that) and only those are placed on days.
      const q = 900_000;
      const cond = `"${v}" BETWEEN 25 AND 230${cutoff == null ? "" : ` AND "${t}" >= ${cutoff}`}`;
      for (const r of query(`SELECT CAST("${t}" / ${q} AS INTEGER) AS b, SUM("${v}") AS s, COUNT(*) AS n FROM "${hrSeries}" WHERE ${cond} GROUP BY b`)) {
        const b = num(r.b);
        if (b == null) continue;
        const d = dayOf(b * q, null, tz);
        if (d < since) continue;
        const a = acc.get(d) ?? { s: 0, n: 0 };
        a.s += Number(r.s);
        a.n += Number(r.n);
        acc.set(d, a);
      }
      for (const [d, a] of acc) get(d).avg_hr = Math.round(a.s / a.n);
      found.push("heart rate");
    }
  } else missing.push("heart rate");

  // Resting heart rate: lowest reading that day.
  const rhr = find(/^resting_heart_rate_record/);
  if (rhr) {
    const c = cols(rhr);
    const v = pick(c, "beats_per_minute", "bpm");
    const t = pick(c, "time", "start_time");
    if (v && t) {
      const off = pick(c, "zone_offset", "start_zone_offset");
      for (const r of query(`SELECT "${v}" AS v, "${t}" AS t${off ? `, "${off}" AS o` : ""} FROM "${rhr}"${after(t)}`)) {
        const bpm = num(r.v);
        const ms = num(r.t);
        if (bpm == null || ms == null || bpm < 20 || bpm > 220) continue;
        const d = dayOf(ms, num(r.o), tz);
        if (d < since) continue;
        const cur = get(d).resting_hr;
        get(d).resting_hr = cur == null ? Math.round(bpm) : Math.min(cur, Math.round(bpm));
      }
      found.push("resting heart rate");
    }
  } else missing.push("resting heart rate");

  // HRV (RMSSD), average that day.
  const hrv = find(/^heart_rate_variability/);
  if (hrv) {
    const c = cols(hrv);
    const v = pick(c, "heart_rate_variability_millis", "rmssd", "value");
    const t = pick(c, "time", "start_time");
    if (v && t) {
      const acc = new Map<string, { s: number; n: number }>();
      for (const r of query(`SELECT "${v}" AS v, "${t}" AS t FROM "${hrv}"${after(t)}`)) {
        const x = num(r.v);
        const ms = num(r.t);
        if (x == null || ms == null || x <= 0 || x > 500) continue;
        const d = dayOf(ms, null, tz);
        if (d < since) continue;
        const a = acc.get(d) ?? { s: 0, n: 0 };
        a.s += x;
        a.n += 1;
        acc.set(d, a);
      }
      for (const [d, a] of acc) get(d).hrv_ms = Math.round(a.s / a.n);
      found.push("HRV");
    }
  }

  // Sleep: sessions counted on the day you woke up; deep sleep from stages (type 5 = deep).
  const sl = find(/^sleep_session_record/);
  if (sl) {
    const c = cols(sl);
    const s = pick(c, "start_time");
    const e = pick(c, "end_time");
    if (s && e) {
      const off = pick(c, "end_zone_offset", "zone_offset");
      const id = pick(c, "row_id", "id", "uuid");
      const app = pick(c, "app_info_id", "app_id");
      const sessions = query(`SELECT "${s}" AS s, "${e}" AS e${off ? `, "${off}" AS o` : ""}${id ? `, "${id}" AS id` : ""}${app ? `, "${app}" AS a` : ""} FROM "${sl}"${after(e)}`);
      const byDay = new Map<string, Map<string, number>>();
      const naps = new Map<string, { minutes: number; longest: number; at: string }>();
      const sessionDay = new Map<string, string>();
      for (const r of sessions) {
        const ms0 = num(r.s);
        const ms1 = num(r.e);
        if (ms0 == null || ms1 == null || ms1 <= ms0 || ms1 - ms0 > 20 * 60 * MIN) continue;
        const d = dayOf(ms1, num(r.o), tz);
        if (r.id != null) sessionDay.set(String(r.id), d);
        if (d < since) continue;
        // Daytime naps count apart, so "last night" and readiness stay about the night.
        if (isNap(ms0, ms1, clockOf(ms1, num(r.o), tz))) {
          const n = naps.get(d) ?? { minutes: 0, longest: 0, at: "" };
          const m = (ms1 - ms0) / MIN;
          naps.set(d, { minutes: n.minutes + m, longest: Math.max(n.longest, m), at: m > n.longest ? clockOf(ms0, num(r.o), tz) : n.at });
          continue;
        }
        const apps = byDay.get(d) ?? new Map<string, number>();
        const a = String(r.a ?? "");
        apps.set(a, (apps.get(a) ?? 0) + (ms1 - ms0) / MIN);
        byDay.set(d, apps);
      }
      for (const [d, apps] of byDay) get(d).sleep_minutes = Math.min(1440, Math.round(Math.max(...apps.values())));
      for (const [d, n] of naps) { get(d).nap_minutes = Math.min(600, Math.round(n.minutes)); get(d).nap_at = n.at; }
      found.push("sleep");
      const stages = find(/^sleep_stages/);
      if (stages) {
        const sc = cols(stages);
        const ps = pick(sc, "parent_key", "session_id", "parent_id");
        const ss = pick(sc, "stage_start_time", "start_time");
        const se = pick(sc, "stage_end_time", "end_time");
        const ty = pick(sc, "stage_type", "type");
        if (ps && ss && se && ty) {
          const deep = new Map<string, number>();
          for (const r of query(`SELECT "${ps}" AS p, "${ss}" AS s, "${se}" AS e, "${ty}" AS ty FROM "${stages}"${after(se)}`)) {
            if (Number(r.ty) !== 5) continue;
            const d = sessionDay.get(String(r.p));
            const ms0 = num(r.s);
            const ms1 = num(r.e);
            if (!d || d < since || ms0 == null || ms1 == null || ms1 <= ms0) continue;
            deep.set(d, (deep.get(d) ?? 0) + (ms1 - ms0) / MIN);
          }
          for (const [d, m] of deep) get(d).deep_sleep_minutes = Math.min(get(d).sleep_minutes ?? 1440, Math.round(m));
          if (deep.size) found.push("deep sleep");
        }
      }
    }
  } else missing.push("sleep");

  // Active minutes: workout sessions that day.
  const ex = find(/^exercise_session_record/);
  if (ex) {
    const c = cols(ex);
    const s = pick(c, "start_time");
    const e = pick(c, "end_time");
    if (s && e) {
      const off = pick(c, "start_zone_offset", "zone_offset");
      const ty = pick(c, "exercise_type", "type");
      const ti = pick(c, "title");
      const acc = new Map<string, number>();
      const raw: (HcSession & { end: number })[] = [];
      for (const r of query(`SELECT "${s}" AS s, "${e}" AS e${off ? `, "${off}" AS o` : ""}${ty ? `, "${ty}" AS ty` : ""}${ti ? `, "${ti}" AS ti` : ""} FROM "${ex}"${after(s)}`)) {
        const ms0 = num(r.s);
        const ms1 = num(r.e);
        if (ms0 == null || ms1 == null || ms1 <= ms0) continue;
        const d = dayOf(ms0, num(r.o), tz);
        if (d < since) continue;
        acc.set(d, (acc.get(d) ?? 0) + (ms1 - ms0) / MIN);
        const minutes = Math.round((ms1 - ms0) / MIN);
        const type = Number(r.ty ?? 0) || 0;
        const title = typeof r.ti === "string" && r.ti.trim() ? r.ti.trim().slice(0, 80) : null;
        if (minutes >= MIN_SESSION_MINUTES && minutes <= 600) raw.push({ day: d, start: ms0, end: ms1, minutes, type, title, kind: classifySession({ type, title, minutes }).kind });
      }
      for (const [d, m] of acc) get(d).active_minutes = Math.min(1440, Math.round(m));
      // The same session written by two apps (band + phone): of overlapping sessions of one kind, keep the first.
      raw.sort((a, b) => a.start - b.start);
      for (const x of raw) {
        const dupe = sessions.some((y) => y.kind === x.kind && Math.min(x.end, y.start + y.minutes * MIN) - Math.max(x.start, y.start) > 0.5 * Math.min(x.minutes, y.minutes) * MIN);
        if (!dupe) sessions.push({ day: x.day, start: x.start, minutes: x.minutes, type: x.type, kind: x.kind, title: x.title });
      }
      found.push("workouts");
    }
  }

  // Weight (stored in grams by Health Connect).
  const weights: HcWeight[] = [];
  const wt = find(/^weight_record/);
  if (wt) {
    const c = cols(wt);
    const v = pick(c, "weight", "weight_kg", "mass");
    const t = pick(c, "time", "start_time");
    if (v && t) {
      const off = pick(c, "zone_offset", "start_zone_offset");
      for (const r of query(`SELECT "${v}" AS v, "${t}" AS t${off ? `, "${off}" AS o` : ""} FROM "${wt}"${after(t)} ORDER BY "${t}"`)) {
        const raw = num(r.v);
        const ms = num(r.t);
        if (raw == null || ms == null) continue;
        const kg = raw > 1000 ? raw / 1000 : raw;
        if (kg < 20 || kg > 350) continue;
        const d = dayOf(ms, num(r.o), tz);
        if (d < since) continue;
        weights.push({ day: d, at: new Date(ms).toISOString(), weight_kg: Math.round(kg * 10) / 10 });
      }
      if (weights.length) found.push("weight");
    }
  }

  return {
    days: [...days.values()].filter((d) => Object.keys(d).length > 1).sort((a, b) => a.day.localeCompare(b.day)),
    weights,
    sessions: sessions.sort((a, b) => a.start - b.start),
    found,
    missing,
    tables,
  };
}

/** The .db file inside an export zip (largest .db, in case there's more than one). */
export function pickDbEntry(names: string[]) {
  return names.filter((n) => /\.db$/i.test(n) && !n.startsWith("__MACOSX")).sort((a, b) => b.length - a.length)[0] ?? null;
}
