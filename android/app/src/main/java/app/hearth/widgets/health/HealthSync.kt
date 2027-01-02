package app.hearth.widgets.health

import android.content.Context
import androidx.core.content.edit
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import app.hearth.widgets.data.Api
import app.hearth.widgets.data.ApiError
import app.hearth.widgets.data.Store
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import kotlin.reflect.KClass

/**
 * Reads the last days from Health Connect on this phone (what Zepp and other apps wrote there) and sends the daily
 * totals to Daybeat. Health Connect's own daily totals are used where it has them: it already picks one source when
 * the phone and a band both counted steps. Only what the person allowed is read.
 */
object HealthSync {
    val READ: Map<String, KClass<out Record>> = linkedMapOf(
        "steps" to StepsRecord::class,
        "sleep" to SleepSessionRecord::class,
        "heart_rate" to HeartRateRecord::class,
        "resting_heart_rate" to RestingHeartRateRecord::class,
        "hrv" to HeartRateVariabilityRmssdRecord::class,
        "calories" to TotalCaloriesBurnedRecord::class,
        "active_calories" to ActiveCaloriesBurnedRecord::class,
        "workouts" to ExerciseSessionRecord::class,
    )
    val readPermissions: Set<String> = READ.values.map { HealthPermission.getReadPermission(it) }.toSet()

    fun available(ctx: Context) = HealthConnectClient.getSdkStatus(ctx) == HealthConnectClient.SDK_AVAILABLE
    fun needsUpdate(ctx: Context) = HealthConnectClient.getSdkStatus(ctx) == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED
    private fun client(ctx: Context) = HealthConnectClient.getOrCreate(ctx)

    /** Whether this phone's Health Connect lets an app read in the background (Android 14+, a recent update). */
    suspend fun backgroundSupported(ctx: Context): Boolean = runCatching {
        client(ctx).features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
    }.getOrDefault(false)

    /** What to ask for: every kind of data, plus background reading where the phone supports it. */
    suspend fun permissionsToRequest(ctx: Context): Set<String> =
        readPermissions + if (backgroundSupported(ctx)) setOf(HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND) else emptySet()

    suspend fun granted(ctx: Context): Set<String> = runCatching { client(ctx).permissionController.getGrantedPermissions() }.getOrDefault(emptySet())

    sealed interface Outcome {
        data class Sent(val days: Int, val sources: List<String>, val lastDataDay: LocalDate?) : Outcome
        data class Failed(val message: String, val retry: Boolean) : Outcome
        data object NotConnected : Outcome
    }

    /** Reads the last [days] days (today included) and posts them. [foreground]: opened by the person, not the worker. */
    suspend fun run(ctx: Context, days: Int = 7, foreground: Boolean = false): Outcome = withContext(Dispatchers.IO) {
        val creds = Store.creds(ctx) ?: return@withContext Outcome.NotConnected
        if (!available(ctx)) return@withContext Outcome.Failed("Health Connect isn't available on this phone", false)
        val have = granted(ctx)
        val kinds = READ.filterValues { HealthPermission.getReadPermission(it) in have }.keys
        if (kinds.isEmpty()) return@withContext Outcome.NotConnected
        if (!foreground && HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND !in have) {
            // Without background reading, Health Connect refuses reads unless Daybeat is on screen.
            return@withContext Outcome.Failed("Syncs when you open the Daybeat app", false)
        }
        try {
            val result = read(ctx, kinds, days)
            val body = HealthDays.toJson(result.days, result.sources, kinds, result.workouts)
            Api.post(creds, "/api/widget/health", body.toString(), readMs = 60_000)
            val last = HealthDays.lastDataDay(result.days)
            HealthStatus.saveSuccess(ctx, result.sources, last, kinds)
            if (days >= 30) HealthStatus.caughtUp(ctx)
            // Fresh steps and sleep: refresh the home-screen widgets (Body today) now, not at the next scheduled pull.
            app.hearth.widgets.sync.Scheduler.refreshNow(ctx)
            Outcome.Sent(result.days.count { !it.empty }, result.sources, last)
        } catch (e: ApiError) {
            HealthStatus.saveError(ctx, e.message ?: "Couldn't send")
            Outcome.Failed(e.message ?: "Couldn't send", e.retryable)
        } catch (e: SecurityException) {
            HealthStatus.saveError(ctx, "Health Connect didn't allow reading just now")
            Outcome.Failed("Health Connect didn't allow reading just now", false)
        } catch (e: Exception) {
            HealthStatus.saveError(ctx, e.message ?: "Couldn't read Health Connect")
            Outcome.Failed(e.message ?: "Couldn't read Health Connect", true)
        }
    }

    private data class Read(val days: List<HealthDay>, val sources: List<String>, val workouts: List<Workout>)

    private suspend fun read(ctx: Context, kinds: Set<String>, days: Int): Read {
        val c = client(ctx)
        val zone = ZoneId.systemDefault()
        val today = LocalDate.now(zone)
        val first = today.minusDays((days - 1).toLong())
        val sources = linkedSetOf<String>()
        val out = (0 until days).associate { first.plusDays(it.toLong()) to HealthDay(first.plusDays(it.toLong())) }.toMutableMap()

        // Daily totals Health Connect works out itself (one source per overlap).
        val metrics = buildSet<AggregateMetric<*>> {
            if ("steps" in kinds) add(StepsRecord.COUNT_TOTAL)
            if ("heart_rate" in kinds) add(HeartRateRecord.BPM_AVG)
            if ("resting_heart_rate" in kinds) add(RestingHeartRateRecord.BPM_AVG)
            if ("calories" in kinds) add(TotalCaloriesBurnedRecord.ENERGY_TOTAL)
            if ("active_calories" in kinds) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
            if ("workouts" in kinds) add(ExerciseSessionRecord.EXERCISE_DURATION_TOTAL)
        }
        if (metrics.isNotEmpty()) {
            val groups = c.aggregateGroupByPeriod(
                // Up to now, not midnight: Health Connect adds resting calories for every minute asked about, so a
                // range reaching into tonight counts calories you haven't burned yet.
                AggregateGroupByPeriodRequest(metrics, TimeRangeFilter.between(first.atStartOfDay(), LocalDateTime.now(zone)), Period.ofDays(1)),
            )
            for (g in groups) {
                val day = g.startTime.toLocalDate()
                val r = g.result
                r.dataOrigins.forEach { sources += HealthDays.appName(it.packageName) }
                val total = r[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories ?: r[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories
                out[day] = (out[day] ?: HealthDay(day)).copy(
                    steps = r[StepsRecord.COUNT_TOTAL]?.takeIf { it > 0 },
                    avgHr = r[HeartRateRecord.BPM_AVG]?.toInt(),
                    restingHr = r[RestingHeartRateRecord.BPM_AVG]?.toInt(),
                    caloriesBurned = total?.takeIf { it in 1.0..20000.0 }?.let { Math.round(it).toInt() },
                    activeMinutes = r[ExerciseSessionRecord.EXERCISE_DURATION_TOTAL]?.toMinutes()?.toInt()?.coerceAtMost(1440)?.takeIf { it > 0 },
                )
            }
        }

        // Sleep: on the day you woke up; asleep = the stages that aren't awake (or the whole session without stages).
        if ("sleep" in kinds) {
            val sessions = readAll(c, SleepSessionRecord::class, first.minusDays(1).atStartOfDay(zone).toInstant(), today.plusDays(1).atStartOfDay(zone).toInstant()).map { s ->
                val awake = setOf(SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED)
                val asleep = if (s.stages.isNotEmpty()) s.stages.filter { it.stage !in awake }.sumOf { java.time.Duration.between(it.startTime, it.endTime).toMinutes() } else java.time.Duration.between(s.startTime, s.endTime).toMinutes()
                val deep = s.stages.filter { it.stage == SleepSessionRecord.STAGE_TYPE_DEEP }.sumOf { java.time.Duration.between(it.startTime, it.endTime).toMinutes() }
                sources += HealthDays.appName(s.metadata.dataOrigin.packageName)
                val end = s.endTime.atZone(zone)
                val nap = HealthDays.isNap(java.time.Duration.between(s.startTime, s.endTime).toMinutes(), end.hour)
                SleepSession(end.toLocalDate(), s.metadata.dataOrigin.packageName, asleep.toInt(), deep.toInt(), nap, "%02d:%02d".format(s.startTime.atZone(zone).hour, s.startTime.atZone(zone).minute))
            }
            for ((day, v) in HealthDays.sleepByDay(sessions)) if (day in out) out[day] = out[day]!!.copy(sleepMinutes = v.first, deepSleepMinutes = v.second.takeIf { it > 0 })
            for ((day, v) in HealthDays.napsByDay(sessions)) if (day in out && v.first > 0) out[day] = out[day]!!.copy(napMinutes = v.first, napAt = v.second)
        }
        if ("hrv" in kinds) {
            val readings = readAll(c, HeartRateVariabilityRmssdRecord::class, first.atStartOfDay(zone).toInstant(), today.plusDays(1).atStartOfDay(zone).toInstant())
                .map { it.time.atZone(zone).toLocalDate() to it.heartRateVariabilityMillis }
            for ((day, v) in HealthDays.averageByDay(readings)) if (day in out && v in 1..500) out[day] = out[day]!!.copy(hrvMs = v)
        }
        // Workouts (gym, walks, badminton…) become workouts in Daybeat's Workouts.
        val workouts = if ("workouts" in kinds) {
            val kept = HealthDays.workouts(
                readAll(c, ExerciseSessionRecord::class, first.atStartOfDay(zone).toInstant(), today.plusDays(1).atStartOfDay(zone).toInstant()).map { s ->
                    Workout(s.startTime.atZone(zone).toLocalDate(), s.startTime.toEpochMilli(), java.time.Duration.between(s.startTime, s.endTime).toMinutes().toInt(), s.exerciseType, s.title)
                },
            )
            // The generic "other workout" type says nothing; the steps taken during it tell a walk from a run.
            if ("steps" in kinds) kept.map { w ->
                if (w.type != ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT) w else runCatching {
                    val from = Instant.ofEpochMilli(w.startMs)
                    val r = c.aggregate(androidx.health.connect.client.request.AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(from, from.plusSeconds(w.minutes * 60L))))
                    w.copy(steps = r[StepsRecord.COUNT_TOTAL])
                }.getOrDefault(w)
            } else kept
        } else emptyList()
        return Read(out.values.toList(), sources.toList(), workouts)
    }

    private suspend fun <T : Record> readAll(c: HealthConnectClient, type: KClass<T>, from: Instant, to: Instant): List<T> {
        val all = mutableListOf<T>()
        var token: String? = null
        do {
            val res = c.readRecords(ReadRecordsRequest(type, TimeRangeFilter.between(from, to), pageToken = token))
            all += res.records
            token = res.pageToken
        } while (token != null && all.size < 20000)
        return all
    }
}

/** Last sync result on this phone (shown on the card; drives the "no new data" notice). */
object HealthStatus {
    private fun p(ctx: Context) = ctx.applicationContext.getSharedPreferences("hearth_health", Context.MODE_PRIVATE)
    fun lastSuccess(ctx: Context): Long = p(ctx).getLong("ok_at", 0)
    fun lastDataDay(ctx: Context): LocalDate? = p(ctx).getString("data_day", null)?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
    fun sources(ctx: Context): List<String> = p(ctx).getString("sources", "")!!.split("|").filter { it.isNotBlank() }
    fun kinds(ctx: Context): List<String> = p(ctx).getString("kinds", "")!!.split("|").filter { it.isNotBlank() }
    fun lastError(ctx: Context): String? = p(ctx).getString("error", null)
    fun lastNotice(ctx: Context): String? = p(ctx).getString("noticed", null)
    fun saveNotice(ctx: Context, day: String) = p(ctx).edit { putString("noticed", day) }
    fun saveSuccess(ctx: Context, sources: List<String>, dataDay: LocalDate?, kinds: Collection<String>) = p(ctx).edit {
        putLong("ok_at", System.currentTimeMillis()).putString("sources", sources.joinToString("|")).putString("kinds", kinds.joinToString("|")).remove("error")
        if (dataDay != null) putString("data_day", dataDay.toString())
    }
    /**
     * Once after an update that reads workouts better (titles and steps), the next sync goes 30 days back so workouts
     * already saved as a plain "Workout" get set right. 7 otherwise.
     */
    private const val CATCH_UP = 3
    fun catchUpDays(ctx: Context): Int = if (p(ctx).getInt("catch_up", 0) < CATCH_UP) 30 else 7
    fun caughtUp(ctx: Context) = p(ctx).edit { putInt("catch_up", CATCH_UP) }
    fun saveError(ctx: Context, message: String) = p(ctx).edit { putString("error", message.take(200)) }
}
