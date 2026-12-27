package app.hearth.widgets.health

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.hearth.widgets.MainActivity
import app.hearth.widgets.R
import java.time.LocalDate
import java.util.concurrent.TimeUnit

/** Reads Health Connect every 3 hours in the background (and once right after connecting). */
class HealthWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result = when (val r = HealthSync.run(applicationContext, days = maxOf(inputData.getInt("days", 7), HealthStatus.catchUpDays(applicationContext)))) {
        is HealthSync.Outcome.Failed -> if (r.retry) Result.retry() else Result.success()
        is HealthSync.Outcome.Sent -> { HealthNotice.checkStale(applicationContext, r.lastDataDay); Result.success() }
        HealthSync.Outcome.NotConnected -> Result.success()
    }

    companion object {
        private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        fun schedule(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<HealthWorker>(3, TimeUnit.HOURS).setConstraints(online).build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("health-periodic", ExistingPeriodicWorkPolicy.KEEP, req)
        }
        /** Right after connecting: the last 30 days (Health Connect keeps 30 days back for a new app). */
        fun syncNow(ctx: Context, days: Int = 7) {
            val req = OneTimeWorkRequestBuilder<HealthWorker>().setConstraints(online).setInputData(androidx.work.workDataOf("days" to days)).build()
            WorkManager.getInstance(ctx).enqueueUniqueWork("health-now", ExistingWorkPolicy.REPLACE, req)
        }
        fun cancel(ctx: Context) {
            WorkManager.getInstance(ctx).cancelUniqueWork("health-periodic")
        }
    }
}

/**
 * "No new data from your band since Monday": when the newest day with steps or sleep is 2+ days old, once a day.
 * The usual cause is Zepp not having synced the band (or writing to Health Connect being off), so it says so.
 */
object HealthNotice {
    private const val CHANNEL = "health_sync"

    fun staleSince(lastDataDay: LocalDate?, today: LocalDate): Boolean = lastDataDay != null && lastDataDay.isBefore(today.minusDays(1))

    fun checkStale(ctx: Context, lastDataDay: LocalDate?) {
        val today = LocalDate.now()
        if (!staleSince(lastDataDay, today) || HealthStatus.lastNotice(ctx) == today.toString()) return
        HealthStatus.saveNotice(ctx, today.toString())
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL) == null) nm.createNotificationChannel(NotificationChannel(CHANNEL, "Health sync", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "When steps and sleep stop arriving from your band." })
        val open = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE)
        val n = android.app.Notification.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_pulse)
            .setContentTitle("No new data from your band since ${lastDataDay!!.dayOfWeek.name.lowercase().replaceFirstChar { it.uppercase() }}")
            .setContentText("Open Zepp so it syncs your band, and check that Health Connect is on in Zepp.")
            .setStyle(android.app.Notification.BigTextStyle().bigText("Open Zepp so it syncs your band, and check that writing to Health Connect is on (Zepp → Profile → Add accounts → Health Connect). Daybeat picks it up within a few hours."))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        runCatching { nm.notify(7702, n) }
    }
}
