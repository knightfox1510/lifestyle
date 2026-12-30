package app.hearth.widgets.health

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

/**
 * One day's totals from Health Connect, as Daybeat stores them. Null = not read (no permission or no data), so the
 * server never overwrites a value it didn't get.
 */
data class HealthDay(
    val date: LocalDate,
    val steps: Long? = null,
    val sleepMinutes: Int? = null,
    val deepSleepMinutes: Int? = null,
    val restingHr: Int? = null,
    val avgHr: Int? = null,
    val activeMinutes: Int? = null,
    val caloriesBurned: Int? = null,
    val hrvMs: Int? = null,
    /** Daytime naps, kept out of sleepMinutes, and when the longest began ("14:20"). */
    val napMinutes: Int? = null,
    val napAt: String? = null,
) {
    val empty get() = listOf(steps, sleepMinutes, restingHr, avgHr, activeMinutes, caloriesBurned, hrvMs).all { it == null }
}

/** A sleep session as read: when it ended (local date), which app wrote it, minutes asleep and deep minutes. */
/** A workout the band or phone recorded: Health Connect's exercise type, start (epoch ms) and length. */
data class Workout(val date: LocalDate, val startMs: Long, val minutes: Int, val type: Int, val title: String? = null, val steps: Long? = null)

data class SleepSession(val wakeDate: LocalDate, val app: String, val asleepMinutes: Int, val deepMinutes: Int, val nap: Boolean = false, val startClock: String? = null)

object HealthDays {
    /**
     * Sleep counts on the day you woke up. Two apps can record the same night (the phone and the band): per day the
     * app with the most sleep counts, not the sum, as the Drive import and Health Connect itself do.
     */
    /** A nap: under 3 hours, ending between 10 am and 8 pm (so "last night" and readiness stay about the night). */
    fun isNap(minutes: Long, endHour: Int) = minutes < 180 && endHour in 10..19

    /** Naps per day: total minutes and when the longest began. */
    fun napsByDay(sessions: List<SleepSession>): Map<LocalDate, Pair<Int, String?>> =
        sessions.filter { it.nap }.groupBy { it.wakeDate }.mapValues { (_, list) ->
            list.sumOf { it.asleepMinutes }.coerceAtMost(600) to list.maxBy { it.asleepMinutes }.startClock
        }

    fun sleepByDay(sessions: List<SleepSession>): Map<LocalDate, Pair<Int, Int>> =
        sessions.filterNot { it.nap }.groupBy { it.wakeDate }.mapValues { (_, list) ->
            val perApp = list.groupBy { it.app }.mapValues { (_, s) -> s.sumOf { it.asleepMinutes } to s.sumOf { it.deepMinutes } }
            val best = perApp.values.maxBy { it.first }
            best.first.coerceAtMost(1440) to best.second.coerceAtMost(best.first.coerceAtMost(1440))
        }

    /** The average of a day's readings (HRV), rounded. */
    fun averageByDay(readings: List<Pair<LocalDate, Double>>): Map<LocalDate, Int> =
        readings.groupBy { it.first }.mapValues { (_, r) -> Math.round(r.map { it.second }.average()).toInt() }

    /** A friendly name for the app that wrote the data (shown in Daybeat so you can see Zepp is writing). */
    fun appName(pkg: String): String = when (pkg) {
        "com.huami.watch.hmwatchmanager", "com.huami.midong", "com.zepp.health" -> "Zepp"
        "com.google.android.apps.fitness" -> "Google Fit"
        "com.sec.android.app.shealth" -> "Samsung Health"
        "com.fitbit.FitbitMobile" -> "Fitbit"
        "com.garmin.android.apps.connectmobile" -> "Garmin Connect"
        "com.xiaomi.wearable", "com.mi.health" -> "Mi Fitness"
        "com.google.android.apps.healthdata", "android" -> "Phone"
        // Some apps' ids end in a random string, which means nothing to anyone.
        else -> pkg.substringAfterLast('.').let { last -> if (last.length > 20 && last.any { it.isDigit() }) "Another app" else last.replaceFirstChar { it.uppercase() } }
    }

    /** What's posted to /api/widget/health: only the fields that were read. */
    /**
     * Workouts worth sending: 10 minutes or more (auto-detected strolls aren't workouts), and of sessions that overlap
     * by more than half (the band and the phone both recorded it) only the first.
     */
    fun workouts(all: List<Workout>): List<Workout> {
        val out = mutableListOf<Workout>()
        for (w in all.filter { it.minutes in 10..600 }.sortedBy { it.startMs }) {
            val dupe = out.any { o -> minOf(w.startMs + w.minutes * 60_000L, o.startMs + o.minutes * 60_000L) - maxOf(w.startMs, o.startMs) > 0.5 * minOf(w.minutes, o.minutes) * 60_000L }
            if (!dupe) out += w
        }
        return out
    }

    fun toJson(days: List<HealthDay>, sources: Collection<String>, kinds: Collection<String>, workouts: List<Workout> = emptyList()): JSONObject =
        JSONObject()
            .put("days", JSONArray().apply {
                days.filterNot { it.empty }.sortedBy { it.date }.forEach { d ->
                    put(JSONObject().put("date", d.date.toString()).apply {
                        d.steps?.let { put("steps", it) }
                        d.sleepMinutes?.let { put("sleep_minutes", it) }
                        d.deepSleepMinutes?.let { put("deep_sleep_minutes", it) }
                        d.restingHr?.let { put("resting_hr", it) }
                        d.avgHr?.let { put("avg_hr", it) }
                        d.activeMinutes?.let { put("active_minutes", it) }
                        d.caloriesBurned?.let { put("calories_burned", it) }
                        d.hrvMs?.let { put("hrv_ms", it) }
                        d.napMinutes?.let { put("nap_minutes", it) }
                        d.napAt?.let { put("nap_at", it) }
                    })
                }
            })
            .put("sources", JSONArray(sources.distinct().take(20)))
            .put("kinds", JSONArray(kinds.distinct().take(20)))
            .put("sessions", JSONArray().apply {
                workouts.takeLast(200).forEach { w -> put(JSONObject().put("date", w.date.toString()).put("start", w.startMs).put("minutes", w.minutes).put("type", w.type).apply {
                    // Zepp writes many sessions as the generic "other workout": its title and the steps taken say what it was.
                    w.title?.takeIf { it.isNotBlank() }?.let { put("title", it.take(80)) }
                    w.steps?.let { put("steps", it) }
                }) }
            })

    /** The last day with steps, for "no new data from your band since…". */
    fun lastDataDay(days: List<HealthDay>): LocalDate? = days.filter { (it.steps ?: 0) > 0 || it.sleepMinutes != null }.maxOfOrNull { it.date }
}
