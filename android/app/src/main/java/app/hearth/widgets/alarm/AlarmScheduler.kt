package app.hearth.widgets.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import app.hearth.widgets.data.Api
import app.hearth.widgets.data.ApiError
import app.hearth.widgets.data.Store
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Sets the planned alarms with AlarmManager.setAlarmClock: exact, allowed in Doze, and shown as the phone's
 * "next alarm" (a clock icon in the status bar). Each alarm is one PendingIntent keyed by its id.
 */
object AlarmScheduler {
    const val EXTRA_ID = "alarm_id"
    const val EXTRA_ATTEMPT = "attempt"

    private fun code(id: String, attempt: Int) = (id.hashCode() * 31) + attempt

    fun ringIntent(ctx: Context, id: String, attempt: Int): PendingIntent =
        PendingIntent.getBroadcast(
            ctx, code(id, attempt),
            Intent(ctx, AlarmReceiver::class.java).setAction("app.hearth.widgets.RING").putExtra(EXTRA_ID, id).putExtra(EXTRA_ATTEMPT, attempt),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    fun canSchedule(ctx: Context): Boolean = ctx.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

    /** Sets one ring at [at]; attempt 0 is the first ring, later ones are repeats and snoozes. */
    fun set(ctx: Context, id: String, at: Long, attempt: Int) {
        val am = ctx.getSystemService(AlarmManager::class.java)
        if (!am.canScheduleExactAlarms()) return
        val show = PendingIntent.getActivity(ctx, 0, AlarmActivity.openIntent(ctx, id), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        am.setAlarmClock(AlarmManager.AlarmClockInfo(at, show), ringIntent(ctx, id, attempt))
    }

    fun cancel(ctx: Context, id: String, attempts: Int = 6) {
        val am = ctx.getSystemService(AlarmManager::class.java)
        for (a in 0..attempts) am.cancel(ringIntent(ctx, id, a))
    }

    /** Replaces what's set with the stored plan and settings (after a refresh, a settings change or a reboot). */
    @Synchronized
    fun apply(ctx: Context) {
        val settings = AlarmStore.settings(ctx)
        val answered = AlarmStore.answered(ctx)
        val now = System.currentTimeMillis()
        val want = (settings.toSchedule(AlarmStore.alarms(ctx), now) + Wake.upcoming(ctx, settings, now)).filter { it.id !in answered }
        val wantIds = want.map { it.id }.toSet()
        for (old in AlarmStore.scheduledIds(ctx) - wantIds) cancel(ctx, old)
        for (a in want) set(ctx, a.id, a.at, 0)
        AlarmStore.saveScheduledIds(ctx, wantIds)
    }

    /** Pulls the plan from Daybeat and applies it. Quietly keeps the old plan when offline. */
    suspend fun refresh(ctx: Context): Boolean = withContext(Dispatchers.IO) {
        val creds = Store.creds(ctx) ?: return@withContext false
        if (!AlarmStore.settings(ctx).on) return@withContext false
        try {
            val reply = Api.get(creds, "/api/widget/alarms")
            AlarmStore.saveAlarms(ctx, AlarmJson.parse(reply))
            AlarmStore.saveLang(ctx, reply.optString("lang", "en"))
            apply(ctx)
            true
        } catch (e: ApiError) {
            false
        }
    }

    fun cancelAll(ctx: Context) {
        for (id in AlarmStore.scheduledIds(ctx)) cancel(ctx, id)
        AlarmStore.saveScheduledIds(ctx, emptySet())
    }
}
