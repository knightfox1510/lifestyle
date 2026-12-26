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
    /**
     * [verb] is TAKEN, SKIP, DISMISS or SNOOZE (SNOOZE:15 for a chosen number of minutes). [only] limits Taken to the
     * doses ticked on the alarm screen (null = all of them).
     */
    suspend fun answer(ctx: Context, id: String, verb: String, only: Set<String>? = null) {
        Ringer.stop(ctx, id)
        val alarm = AlarmStore.find(ctx, id)
        when {
            verb.startsWith("SNOOZE") -> {
                val minutes = verb.substringAfter(':', "").toIntOrNull() ?: AlarmStore.settings(ctx).snoozeMinutes
                AlarmScheduler.cancel(ctx, id)
                AlarmScheduler.set(ctx, id, System.currentTimeMillis() + minutes * 60_000L, 1)
                return
            }
            verb == "TAKEN" -> alarm?.items?.filter { only == null || it.key in only }?.forEach { item -> log(ctx, item, "taken") }
            // Skip only marks medicines; a supplement not taken is simply left unticked.
            verb == "SKIP" -> alarm?.items?.filter { !it.supp }?.forEach { item -> log(ctx, item, "skipped") }
        }
        AlarmScheduler.cancel(ctx, id)
        if (id != AlarmReceiver.TEST_ID) AlarmStore.markAnswered(ctx, id)
    }

    /** Queued like a widget tap: delivered when online, retried if not. */
    private suspend fun log(ctx: Context, item: AlarmItem, status: String) {
        if (item.supp) {
            Sync.tap(ctx, "/api/widget/supplement", JSONObject().put("supplementId", item.medicineId).apply { item.ownerId?.let { put("ownerId", it) } }) { it }
            return
        }
        val body = JSONObject().put("medicineId", item.medicineId).put("time", item.time).put("status", status)
        // A carer's alarm: logged for the person it belongs to (the server checks the hand-over).
        item.ownerId?.let { body.put("ownerId", it) }
        Sync.tap(ctx, "/api/widget/dose", body) { it }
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
