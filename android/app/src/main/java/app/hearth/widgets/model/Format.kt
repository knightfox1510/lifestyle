package app.hearth.widgets.model

import java.util.Locale

/** "13:05" → "1:05 pm" */
fun time12(hhmm: String): String {
    val h = hhmm.substring(0, 2).toInt()
    val m = hhmm.substring(3, 5)
    return "${if (h % 12 == 0) 12 else h % 12}:$m ${if (h < 12) "am" else "pm"}"
}

fun mlText(n: Int): String = String.format(Locale.US, "%,d", n)

fun litres(n: Int): String = if (n >= 1000) String.format(Locale.US, "%.1f L", n / 1000.0) else "$n ml"

fun greeting(hhmm: String): String {
    val h = hhmm.substring(0, 2).toInt()
    return when {
        h < 12 -> "Good morning"
        h < 17 -> "Good afternoon"
        else -> "Good evening"
    }
}

/** "1h late", "20 min late", or "" when not late. */
fun lateText(now: String, time: String): String {
    val d = minutes(now) - minutes(time)
    return when {
        d <= 0 -> ""
        d < 60 -> "$d min late"
        else -> "${d / 60}h late"
    }
}

private fun minutes(hhmm: String) = hhmm.substring(0, 2).toInt() * 60 + hhmm.substring(3, 5).toInt()

/** "Fri, 18 Dec" from "2026-12-18" (no java.time needed for display, keeps it cheap). */
fun dateText(iso: String): String = runCatching {
    val d = java.time.LocalDate.parse(iso)
    String.format(Locale.US, "%s, %d %s", d.dayOfWeek.getDisplayName(java.time.format.TextStyle.SHORT, Locale.US), d.dayOfMonth, d.month.getDisplayName(java.time.format.TextStyle.SHORT, Locale.US))
}.getOrDefault(iso)

fun mealLabel(meal: String) = meal.replaceFirstChar { it.uppercase() }

/** "today", "tomorrow", "in 5 days", "3 days ago". */
fun inDays(d: Int): String = when {
    d < -1 -> "${-d} days ago"
    d == -1 -> "yesterday"
    d == 0 -> "today"
    d == 1 -> "tomorrow"
    else -> "in $d days"
}

fun hoursMinutes(min: Int): String = "${min / 60}h ${min % 60}m"
