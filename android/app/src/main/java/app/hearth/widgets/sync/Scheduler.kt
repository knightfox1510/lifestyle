package app.hearth.widgets.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.CoroutineWorker
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

object Scheduler {
    /** Delivers queued taps right away (expedited), retrying with backoff when offline. */
    fun flushSoon(ctx: Context) {
        val req = OneTimeWorkRequestBuilder<OutboxWorker>()
            .setConstraints(online)
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(ctx).enqueueUniqueWork("outbox", ExistingWorkPolicy.KEEP, req)
    }

    /** Safety net: every 15 minutes (the Android minimum), whatever else happens. */
    fun ensurePeriodic(ctx: Context) {
        val req = PeriodicWorkRequestBuilder<RefreshWorker>(15, TimeUnit.MINUTES).setConstraints(online).build()
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("refresh-periodic", ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun cancelAll(ctx: Context) {
        WorkManager.getInstance(ctx).cancelUniqueWork("refresh-periodic")
        WorkManager.getInstance(ctx).cancelUniqueWork("refresh-next")
        WorkManager.getInstance(ctx).cancelUniqueWork("outbox")
    }

    /** The server says when something will change (a dose is due): refresh then. */
    fun refreshAt(ctx: Context, atMillis: Long) {
        val delay = (atMillis - System.currentTimeMillis()).coerceIn(60_000L, 20 * 60_000L)
        val req = OneTimeWorkRequestBuilder<RefreshWorker>().setConstraints(online).setInitialDelay(delay, TimeUnit.MILLISECONDS).build()
        WorkManager.getInstance(ctx).enqueueUniqueWork("refresh-next", ExistingWorkPolicy.REPLACE, req)
    }

    fun refreshNow(ctx: Context) {
        val req = OneTimeWorkRequestBuilder<RefreshWorker>().setConstraints(online).setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST).build()
        WorkManager.getInstance(ctx).enqueueUniqueWork("refresh-now", ExistingWorkPolicy.REPLACE, req)
    }
}

class OutboxWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result = when (Sync.flush(applicationContext)) {
        Flush.RETRY -> Result.retry()
        else -> Result.success()
    }
}

class RefreshWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        // Taps first, so a refresh never shows older numbers than what you just did.
        if (Sync.flush(applicationContext) == Flush.RETRY) return Result.retry()
        Sync.refresh(applicationContext)
        return Result.success()
    }
}
