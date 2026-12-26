package app.hearth.widgets.alarm

import android.content.Context
import androidx.core.content.edit
import org.json.JSONObject

/** The planned alarms and this phone's alarm settings, in app-private prefs (like the widget summary). */
object AlarmStore {
    private fun p(ctx: Context) = ctx.applicationContext.getSharedPreferences("hearth_alarms", Context.MODE_PRIVATE)

    @Synchronized fun alarms(ctx: Context): List<Alarm> = p(ctx).getString("alarms", null)?.let { runCatching { AlarmJson.parse(JSONObject(it)) }.getOrNull() } ?: emptyList()
    @Synchronized fun saveAlarms(ctx: Context, list: List<Alarm>) = p(ctx).edit { putString("alarms", AlarmJson.toJson(list).toString()) }
    fun find(ctx: Context, id: String) = if (id.startsWith("wake:")) Wake.alarm(ctx, id.removePrefix("wake:")) else settings(ctx).forPhone(alarms(ctx)).firstOrNull { it.id == id }

    /** The app language (en, hi, mr), for reading alarms aloud. */
    fun lang(ctx: Context): String = p(ctx).getString("lang", "en") ?: "en"
    fun saveLang(ctx: Context, lang: String) = p(ctx).edit { putString("lang", lang) }

    fun settings(ctx: Context): AlarmSettings {
        val s = p(ctx)
        return AlarmSettings(
            on = s.getBoolean("on", false),
            kinds = s.getStringSet("kinds", null)?.toSet() ?: AlarmSettings().kinds,
            rings = s.getInt("rings", 3),
            snoozeMinutes = s.getInt("snooze", 10),
            readAloud = s.getBoolean("speak", true),
            wakeOn = s.getBoolean("wake", false),
            wakeWeekday = s.getString("wake_wd", "07:00") ?: "07:00",
            wakeWeekend = s.getString("wake_we", "08:30") ?: "08:30",
            family = s.getBoolean("family", true),
        )
    }
    fun saveSettings(ctx: Context, v: AlarmSettings) = p(ctx).edit { putBoolean("on", v.on).putStringSet("kinds", v.kinds).putInt("rings", v.rings).putInt("snooze", v.snoozeMinutes).putBoolean("speak", v.readAloud).putBoolean("wake", v.wakeOn).putString("wake_wd", v.wakeWeekday).putString("wake_we", v.wakeWeekend).putBoolean("family", v.family) }

    /** Ids set with AlarmManager, so they can be cancelled when the plan changes. */
    fun scheduledIds(ctx: Context): Set<String> = p(ctx).getStringSet("scheduled", emptySet())!!.toSet()
    fun saveScheduledIds(ctx: Context, ids: Set<String>) = p(ctx).edit { putStringSet("scheduled", ids) }

    /** Answered alarms (taken, skipped, dismissed): never ring again, even if a refresh still lists them. */
    fun answered(ctx: Context): Set<String> = p(ctx).getStringSet("answered", emptySet())!!.toSet()
    fun markAnswered(ctx: Context, id: String) {
        val keep = answered(ctx).filter { a -> alarms(ctx).any { it.id == a } }.toSet()
        p(ctx).edit { putStringSet("answered", keep + id) }
    }
    fun clear(ctx: Context) = p(ctx).edit { remove("alarms").remove("scheduled").remove("answered") }
}
