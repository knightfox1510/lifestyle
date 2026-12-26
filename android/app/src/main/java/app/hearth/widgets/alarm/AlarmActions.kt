package app.hearth.widgets.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.hearth.widgets.sync.Sync
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Taken, Snooze, Skip and OK: from the alarm screen or the notification's buttons. */
object AlarmActions {
    suspend fun answer(ctx: Context, id: String, verb: String) {
        Ringer.stop(ctx, id)
        val alarm = AlarmStore.find(ctx, id)
        when (verb) {
            "SNOOZE" -> {
                val s = AlarmStore.settings(ctx)
                AlarmScheduler.cancel(ctx, id)
                AlarmScheduler.set(ctx, id, System.currentTimeMillis() + s.snoozeMinutes * 60_000L, 1)
                return
            }
            "TAKEN", "SKIP" -> alarm?.items?.forEach { item ->
                // Queued like a widget tap: delivered when online, retried if not.
                val body = JSONObject().put("medicineId", item.medicineId).put("time", item.time).put("status", if (verb == "TAKEN") "taken" else "skipped")
                // A carer's alarm: logged for the person it belongs to (the server checks the hand-over).
                item.ownerId?.let { body.put("ownerId", it) }
                Sync.tap(ctx, "/api/widget/dose", body) { it }
            }
        }
        AlarmScheduler.cancel(ctx, id)
        if (id != AlarmReceiver.TEST_ID) AlarmStore.markAnswered(ctx, id)
    }
}

class AlarmActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra(AlarmScheduler.EXTRA_ID) ?: return
        val verb = intent.action?.substringAfterLast('.') ?: return
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch { try { AlarmActions.answer(context, id, verb) } finally { pending.finish() } }
    }
}

/** After a reboot, a time or time-zone change, an app update or the exact-alarm permission being granted. */
class AlarmBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                AlarmScheduler.apply(context)
                AlarmScheduler.refresh(context)
            } finally { pending.finish() }
        }
    }
}
