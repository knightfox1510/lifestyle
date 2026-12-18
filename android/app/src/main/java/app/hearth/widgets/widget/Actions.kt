package app.hearth.widgets.widget

import android.content.Context
import androidx.glance.GlanceId
import androidx.glance.action.ActionParameters
import androidx.glance.appwidget.action.ActionCallback
import app.hearth.widgets.model.Next
import app.hearth.widgets.model.Optimistic
import app.hearth.widgets.data.Store
import app.hearth.widgets.sync.Sync
import org.json.JSONObject
import java.util.UUID

val ML = ActionParameters.Key<Int>("ml")
val MED = ActionParameters.Key<String>("medicineId")
val TIME = ActionParameters.Key<String>("time")
val ITEM = ActionParameters.Key<String>("itemId")

/** +250 / +500 ml. The id makes a retried request harmless. */
class LogWaterAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val ml = parameters[ML] ?: return
        Sync.tap(context, "/api/widget/water", JSONObject().put("ml", ml).put("requestId", UUID.randomUUID().toString())) { Optimistic.water(it, ml) }
    }
}

class TakeDoseAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val med = parameters[MED] ?: return
        val time = parameters[TIME] ?: return
        Sync.tap(context, "/api/widget/dose", JSONObject().put("medicineId", med).put("time", time).put("status", "taken")) { Optimistic.dose(it, med, time) }
    }
}

/** Quick-log strip: take whichever dose is first in line, if any. */
class TakeNextDoseAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val dose = Store.summary(context)?.next?.filterIsInstance<Next.Dose>()?.firstOrNull() ?: return
        Sync.tap(context, "/api/widget/dose", JSONObject().put("medicineId", dose.medicineId).put("time", dose.time).put("status", "taken")) { Optimistic.dose(it, dose.medicineId, dose.time) }
    }
}

class TickGroceryAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[ITEM] ?: return
        Sync.tap(context, "/api/widget/grocery", JSONObject().put("toggle", id).put("checked", true)) { Optimistic.groceryTicked(it, id) }
    }
}

val CLASS_ID = ActionParameters.Key<String>("classId")
val CLASS_STATUS = ActionParameters.Key<String>("status")

/** Workout Done / Skipped. Tapping the status it already has clears it. */
class MarkClassAction : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        val id = parameters[CLASS_ID] ?: return
        val wanted = parameters[CLASS_STATUS] ?: return
        val current = Store.summary(context)?.fitness?.firstOrNull { it.id == id }?.status
        val next = if (current == wanted) null else wanted
        Sync.tap(context, "/api/widget/fitness", JSONObject().put("classId", id).put("status", next ?: JSONObject.NULL)) { Optimistic.classStatus(it, id, next) }
    }
}
