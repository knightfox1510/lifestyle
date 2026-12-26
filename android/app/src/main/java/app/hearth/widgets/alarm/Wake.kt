package app.hearth.widgets.alarm

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * The wake-up alarm: set on this phone (weekday and weekend times), and it says what's first today from the
 * planned alarms (doses, tests, classes), in the app language.
 */
object Wake {
    private val day = SimpleDateFormat("yyyy-MM-dd", Locale.US)

    private val words = mapOf(
        "en" to Triple("Good morning", "First up", "Nothing planned this morning."),
        "hi" to Triple("सुप्रभात", "सबसे पहले", "आज सुबह कुछ तय नहीं है।"),
        "mr" to Triple("सुप्रभात", "सर्वात आधी", "आज सकाळी काही ठरलेले नाही."),
    )

    /** Pure: the wake time for a date (weekend = Saturday or Sunday). */
    fun timeFor(s: AlarmSettings, dow: Int): String = if (dow == Calendar.SATURDAY || dow == Calendar.SUNDAY) s.wakeWeekend else s.wakeWeekday

    /** Pure: the morning summary from that day's planned alarms (after the wake time, before 13:00), first three. */
    fun summary(plan: List<Alarm>, date: String, wake: String, lang: String): Pair<String, String> {
        val (hello, first, nothing) = words[lang] ?: words.getValue("en")
        val todays = plan.filter { it.date == date && it.time >= wake && it.time < "13:00" }.sortedBy { it.time }.take(3)
        val body = if (todays.isEmpty()) nothing else "$first: " + todays.joinToString("; ") { "${it.time} ${it.title}" }
        return hello to body
    }

    fun upcoming(ctx: Context, s: AlarmSettings, now: Long): List<Alarm> {
        if (!s.on || !s.wakeOn) return emptyList()
        return (0..1).mapNotNull { offset ->
            val c = Calendar.getInstance().apply { timeInMillis = now; add(Calendar.DAY_OF_YEAR, offset) }
            alarm(ctx, day.format(c.time))?.takeIf { it.at > now }
        }
    }

    fun alarm(ctx: Context, date: String): Alarm? {
        val s = AlarmStore.settings(ctx)
        val d = runCatching { day.parse(date) }.getOrNull() ?: return null
        val c = Calendar.getInstance().apply { time = d }
        val time = timeFor(s, c.get(Calendar.DAY_OF_WEEK))
        val (h, m) = time.split(":").map { it.toInt() }
        c.set(Calendar.HOUR_OF_DAY, h); c.set(Calendar.MINUTE, m); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0)
        val (title, body) = summary(AlarmStore.alarms(ctx), date, time, AlarmStore.lang(ctx))
        return Alarm("wake:$date", "wake", c.timeInMillis, date, time, title, body, emptyList(), speak = "$title. $body")
    }
}
