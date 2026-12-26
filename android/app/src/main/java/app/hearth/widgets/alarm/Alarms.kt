package app.hearth.widgets.alarm

import org.json.JSONArray
import org.json.JSONObject

/** One dose in a grouped medicine alarm. */
data class AlarmItem(
    val medicineId: String, val time: String, val date: String, val label: String, val dose: String, val note: String?,
    /** The pill drawing: shape name (round, oval, capsule, softgel, liquid, sachet, drops, inhaler, injection) and colour. */
    val shape: String = "round", val color: String = "#F4F1EA",
    /** Stock left, and whether it's time to reorder. */
    val stock: Int? = null, val low: Boolean = false,
    val last: Boolean = false,
    /** On a carer's phone: whose dose it is, so Taken logs it for them. */
    val ownerId: String? = null,
)

/** An alarm the server planned: kinds are dose, dose_change, fast and leave. [at] is epoch millis. */
data class Alarm(val id: String, val kind: String, val at: Long, val date: String, val time: String, val title: String, val body: String, val items: List<AlarmItem>, val speak: String = "") {
    val isDose get() = kind == "dose"
}

object AlarmJson {
    fun parse(o: JSONObject): List<Alarm> {
        val arr = o.optJSONArray("alarms") ?: return emptyList()
        return (0 until arr.length()).mapNotNull { i -> runCatching { alarm(arr.getJSONObject(i)) }.getOrNull() }
    }

    private fun str(o: JSONObject, k: String): String? = if (o.isNull(k)) null else o.optString(k).ifEmpty { null }

    fun alarm(a: JSONObject): Alarm {
        val items = a.optJSONArray("items") ?: JSONArray()
        return Alarm(
            id = a.getString("id"), kind = a.getString("kind"), at = a.getLong("at"), date = a.getString("date"), time = a.getString("time"),
            title = a.getString("title"), body = a.optString("body"), speak = a.optString("speak"),
            items = (0 until items.length()).map { j ->
                val it = items.getJSONObject(j)
                AlarmItem(
                    it.getString("medicineId"), it.getString("time"), it.getString("date"), it.getString("label"), it.getString("dose"), str(it, "note"),
                    shape = it.optString("shape", "round"), color = it.optString("color", "#F4F1EA"),
                    stock = if (it.isNull("stock") || !it.has("stock")) null else it.optInt("stock"), low = it.optBoolean("low"), last = it.optBoolean("last"),
                    ownerId = str(it, "ownerId"),
                )
            },
        )
    }

    fun toJson(list: List<Alarm>): JSONObject = JSONObject().put("alarms", JSONArray().apply {
        list.forEach { a ->
            put(JSONObject().put("id", a.id).put("kind", a.kind).put("at", a.at).put("date", a.date).put("time", a.time).put("title", a.title).put("body", a.body).put("speak", a.speak)
                .put("items", JSONArray().apply {
                    a.items.forEach {
                        put(JSONObject().put("medicineId", it.medicineId).put("time", it.time).put("date", it.date).put("label", it.label).put("dose", it.dose).put("note", it.note ?: JSONObject.NULL)
                            .put("shape", it.shape).put("color", it.color).put("stock", it.stock ?: JSONObject.NULL).put("low", it.low).put("last", it.last).put("ownerId", it.ownerId ?: JSONObject.NULL))
                    }
                }))
        }
    })
}

/** What rings as an alarm on this phone, and how persistently. Kept on the phone (it's about this phone). */
data class AlarmSettings(
    val on: Boolean = false,
    val kinds: Set<String> = setOf("dose", "dose_change", "fast", "leave"),
    /** How many times it rings in all when there's no answer (1 = once). */
    val rings: Int = 3,
    val snoozeMinutes: Int = 10,
    /** Say what it's for out loud (in the app language), between rings. */
    val readAloud: Boolean = true,
    /** A wake-up alarm that says what's first today. Times are "HH:MM"; weekends are Saturday and Sunday. */
    val wakeOn: Boolean = false,
    val wakeWeekday: String = "07:00",
    val wakeWeekend: String = "08:30",
) {
    fun rings(a: Alarm) = on && a.kind in kinds

    /** Which of these should be set now: enabled kinds, in the future, soonest first, at most [max] (Android limits alarms per app). */
    fun toSchedule(all: List<Alarm>, now: Long, max: Int = 40): List<Alarm> = all.filter { rings(it) && it.at > now }.sortedBy { it.at }.take(max)
}
