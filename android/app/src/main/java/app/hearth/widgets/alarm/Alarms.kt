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
    /** A supplement ([medicineId] is then its id): Taken ticks it, Skip leaves it. */
    val supp: Boolean = false,
) {
    /** One dose in the alarm, for ticking a few of them. */
    val key get() = "$medicineId|$time"
}

/** An alarm the server planned: kinds are dose, supp, dose_change, fast, leave and class. [at] is epoch millis. */
data class Alarm(val id: String, val kind: String, val at: Long, val date: String, val time: String, val title: String, val body: String, val items: List<AlarmItem>, val speak: String = "") {
    val isDose get() = kind == "dose" || kind == "supp"
    /** Set by a family member on their own item ("Alert family"). */
    val isFamily get() = id.startsWith("watch:")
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
                    ownerId = str(it, "ownerId"), supp = it.optBoolean("supp"),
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
                            .put("shape", it.shape).put("color", it.color).put("stock", it.stock ?: JSONObject.NULL).put("low", it.low).put("last", it.last).put("ownerId", it.ownerId ?: JSONObject.NULL).put("supp", it.supp))
                    }
                }))
        }
    })
}

/** What rings as an alarm on this phone, and how persistently. Kept on the phone (it's about this phone). */
data class AlarmSettings(
    val on: Boolean = false,
    /** Supplements ("supp") are left out until ticked. */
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
    /** Family alerts: items a family member chose to ring on this phone too (on unless turned off here). */
    val family: Boolean = true,
) {
    fun rings(a: Alarm) = on && if (a.isFamily) family else a.kind in kinds

    /**
     * The plan as this phone rings it: supplements left out unless ticked, and a supplement alarm at the same minute
     * as a medicine alarm joined into it (one ring, one screen, one Taken), keeping the medicine alarm's id.
     */
    fun forPhone(all: List<Alarm>): List<Alarm> {
        if ("supp" !in kinds) return all.filter { it.kind != "supp" }
        // Only this person's own alarms join (not a carer's or a family alert, which are someone else's).
        val own = { a: Alarm -> a.id.startsWith("dose:") || a.id.startsWith("supp:") }
        val doses = all.filter { it.kind == "dose" && "dose" in kinds && own(it) }.associateBy { it.at }
        val joined = all.filter { it.kind == "supp" && own(it) && doses[it.at] != null }.associateBy { it.at }
        return all.mapNotNull { a ->
            when {
                a.kind == "supp" && own(a) && a.at in joined -> null
                a.kind == "dose" && own(a) && a.at in joined -> joined.getValue(a.at).let { s -> a.copy(items = a.items + s.items, body = a.body + "\n" + s.body, speak = listOf(a.speak, s.speak).filter { it.isNotBlank() }.joinToString(" ")) }
                else -> a
            }
        }
    }

    /** Which of these should be set now: enabled kinds, in the future, soonest first, at most [max] (Android limits alarms per app). */
    fun toSchedule(all: List<Alarm>, now: Long, max: Int = 40): List<Alarm> = forPhone(all).filter { rings(it) && it.at > now }.sortedBy { it.at }.take(max)
}
