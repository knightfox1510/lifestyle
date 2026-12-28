package app.hearth.widgets.alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.provider.Settings
import app.hearth.widgets.R
import app.hearth.widgets.data.Api
import app.hearth.widgets.data.Store
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/**
 * An alarm goes off: an alarm-sound notification that loops (insistent) with a full-screen screen over the lock
 * screen, and the next ring set in case nobody answers. A repeat first checks Daybeat, so a dose already logged
 * on another device (or by a partner) doesn't ring again.
 */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra(AlarmScheduler.EXTRA_ID) ?: return
        val attempt = intent.getIntExtra(AlarmScheduler.EXTRA_ATTEMPT, 0)
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                if (id != TEST_ID && id in AlarmStore.answered(context)) return@launch
                // A repeat, or a family alert (it may have been marked on another phone since the plan was fetched).
                if ((attempt > 0 || id.startsWith("watch:")) && stillDueOnServer(context, id) == false) { AlarmStore.markAnswered(context, id); return@launch }
                val alarm = AlarmStore.find(context, id) ?: if (id == TEST_ID) testAlarm() else return@launch
                Ringer.ring(context, alarm, attempt)
                val s = AlarmStore.settings(context)
                if (id != TEST_ID && attempt + 1 < s.rings) AlarmScheduler.set(context, id, System.currentTimeMillis() + s.snoozeMinutes * 60_000L, attempt + 1)
            } finally { pending.finish() }
        }
    }

    /** null = couldn't tell (offline): ring anyway. */
    private suspend fun stillDueOnServer(ctx: Context, id: String): Boolean? {
        val creds = Store.creds(ctx) ?: return null
        return withTimeoutOrNull(5_000) { runCatching { AlarmJson.parse(Api.get(creds, "/api/widget/alarms")).any { it.id == id } }.getOrNull() }
    }

    companion object {
        const val TEST_ID = "test"
        fun testAlarm() = Alarm(TEST_ID, "test", System.currentTimeMillis(), "", "", "Test alarm", "This is how your alarms will ring.", emptyList())
    }
}

object Ringer {
    const val CHANNEL = "alarms"

    fun ensureChannel(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL) != null) return
        nm.createNotificationChannel(NotificationChannel(CHANNEL, "Alarms", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Medicine doses and tests that ring like an alarm, even on silent."
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 600, 400, 600, 400, 600)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setBypassDnd(true)
        })
    }

    const val QUIET = "alarms_quiet"

    private fun notificationId(id: String) = id.hashCode()

    /**
     * While the alarm screen is open it plays the sound itself (so it can pause to read aloud): the notification
     * stays, with its buttons, but goes quiet.
     */
    fun quiet(ctx: Context, a: Alarm) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(QUIET) == null) nm.createNotificationChannel(NotificationChannel(QUIET, "Alarm in progress", NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null); enableVibration(false) })
        nm.notify(notificationId(a.id), build(ctx, a, 0, QUIET).build())
    }

    fun ring(ctx: Context, a: Alarm, attempt: Int) {
        ensureChannel(ctx)
        val n = build(ctx, a, attempt, CHANNEL).build().apply { flags = flags or Notification.FLAG_INSISTENT }
        ctx.getSystemService(NotificationManager::class.java).notify(notificationId(a.id), n)
        open(ctx, a)
    }

    /**
     * Android only opens a full-screen intent by itself when the screen is off or locked. With "Display over other
     * apps" allowed, the alarm screen is opened directly, so it also takes over while the phone is in use.
     */
    private fun open(ctx: Context, a: Alarm) {
        if (!Settings.canDrawOverlays(ctx)) return
        runCatching { ctx.startActivity(AlarmActivity.openIntent(ctx, a.id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    private fun build(ctx: Context, a: Alarm, attempt: Int, channel: String): Notification.Builder {
        val full = PendingIntent.getActivity(ctx, notificationId(a.id), AlarmActivity.openIntent(ctx, a.id), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        fun action(verb: String, label: String) = Notification.Action.Builder(null, label,
            PendingIntent.getBroadcast(ctx, notificationId(a.id) + verb.hashCode(), Intent(ctx, AlarmActionReceiver::class.java).setAction("app.hearth.widgets.$verb").putExtra(AlarmScheduler.EXTRA_ID, a.id), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build()
        val b = Notification.Builder(ctx, channel)
            .setSmallIcon(R.drawable.ic_pill)
            .setContentTitle(if (attempt > 0) "${a.title} (again)" else a.title)
            .setContentText(a.body.lineSequence().firstOrNull() ?: "")
            .setStyle(Notification.BigTextStyle().bigText(a.body))
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(full)
            .setOngoing(true)
            .setAutoCancel(false)
            // Rings for up to 3 minutes; the next ring (if any) is already set.
            .setTimeoutAfter(3 * 60_000L)
        // Only the ringing one opens the full-screen alarm; the quiet copy must not open it again.
        if (channel == CHANNEL) b.setFullScreenIntent(full, true)
        if (a.isDose) { b.addAction(action("TAKEN", "Taken")).addAction(action("SNOOZE", "Snooze")); if (a.items.any { !it.supp }) b.addAction(action("SKIP", "Skip")) }
        else b.addAction(action("DISMISS", "OK")).addAction(action("SNOOZE", "Snooze"))
        return b
    }

    fun stop(ctx: Context, id: String) = ctx.getSystemService(NotificationManager::class.java).cancel(notificationId(id))
}
