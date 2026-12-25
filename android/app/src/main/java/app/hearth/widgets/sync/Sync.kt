package app.hearth.widgets.sync

import android.content.Context
import app.hearth.widgets.data.Api
import app.hearth.widgets.data.ApiError
import app.hearth.widgets.data.Pending
import app.hearth.widgets.data.Store
import app.hearth.widgets.model.Optimistic
import app.hearth.widgets.model.Summary
import app.hearth.widgets.model.SummaryJson
import app.hearth.widgets.widget.HearthWidgets
import app.hearth.widgets.alarm.AlarmScheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.UUID

enum class Flush { DONE, RETRY, REPAIR }

object Sync {
    /**
     * A tap: change what the widget shows right now, queue the request, and
     * let a background worker deliver it. The tap never waits for the network.
     * Every request carries its own id, so delivering it twice does nothing.
     */
    suspend fun tap(ctx: Context, path: String, body: JSONObject, optimistic: (Summary) -> Summary) {
        withContext(Dispatchers.IO) {
            Store.update(ctx, optimistic)
            Store.outboxAdd(ctx, Pending(UUID.randomUUID().toString(), path, body.toString()))
        }
        HearthWidgets.updateAll(ctx)
        Scheduler.flushSoon(ctx)
    }

    /** Sends queued taps in order. Stops (to retry later) at the first network failure. */
    suspend fun flush(ctx: Context): Flush = withContext(Dispatchers.IO) {
        val creds = Store.creds(ctx) ?: return@withContext Flush.DONE
        var resync = false
        var result = Flush.DONE
        while (true) {
            val item = Store.outboxPeek(ctx) ?: break
            try {
                val reply = Api.post(creds, item.path, item.body)
                Store.outboxRemove(ctx, item.id)
                // While more taps are waiting, keep showing our own state rather than flicker back to the server's.
                if (Store.outboxSize(ctx) == 0) reply.optJSONObject("summary")?.let { Store.merge(ctx, SummaryJson.parse(it)) }
            } catch (e: ApiError) {
                when {
                    e.unauthorized -> { Store.setNeedsRepair(ctx, true); result = Flush.REPAIR }
                    e.retryable -> result = Flush.RETRY
                    else -> { Store.outboxRemove(ctx, item.id); resync = true } // the server said no: drop it and show the truth
                }
                if (result != Flush.DONE) break
            }
        }
        if (resync) refresh(ctx)
        HearthWidgets.updateAll(ctx)
        result
    }

    /** Pulls a fresh summary and schedules the next pull from the server's own hint. */
    suspend fun refresh(ctx: Context): Boolean = withContext(Dispatchers.IO) {
        val creds = Store.creds(ctx) ?: return@withContext false
        try {
            val s = SummaryJson.parse(Api.get(creds, "/api/widget/summary?sections=" + Sections.forInstalled(ctx)))
            // Keep taps that haven't reached the server yet: don't overwrite them with older numbers.
            if (Store.outboxSize(ctx) == 0) Store.merge(ctx, s)
            Store.setNeedsRepair(ctx, false)
            Scheduler.refreshAt(ctx, s.refreshAt)
            HearthWidgets.updateAll(ctx)
            // Alarms ride along: a dose logged elsewhere drops out, a new one gets set.
            AlarmScheduler.refresh(ctx)
            true
        } catch (e: ApiError) {
            if (e.unauthorized) {
                Store.setNeedsRepair(ctx, true)
                HearthWidgets.updateAll(ctx)
            }
            false
        }
    }
}
