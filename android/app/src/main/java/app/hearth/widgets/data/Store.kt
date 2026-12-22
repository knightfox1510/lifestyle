package app.hearth.widgets.data

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import app.hearth.widgets.model.Summary
import app.hearth.widgets.model.SummaryJson
import org.json.JSONArray
import org.json.JSONObject

data class Creds(val host: String, val token: String)
data class Pending(val id: String, val path: String, val body: String)

/**
 * Everything the app keeps on the phone. The token lives in encrypted prefs;
 * the cached summary (what widgets draw) sits in plain app-private prefs so a
 * widget can render without waking the keystore. Backups are off (manifest).
 */
object Store {
    private var secure: SharedPreferences? = null

    private fun secure(ctx: Context): SharedPreferences = secure ?: synchronized(this) {
        secure ?: run {
            val app = ctx.applicationContext
            val key = MasterKey.Builder(app).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
            EncryptedSharedPreferences.create(
                app, "hearth_secure", key,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
            ).also { secure = it }
        }
    }

    private fun plain(ctx: Context) = ctx.applicationContext.getSharedPreferences("hearth_cache", Context.MODE_PRIVATE)

    // ---- pairing ----------------------------------------------------------
    fun creds(ctx: Context): Creds? = runCatching {
        val p = secure(ctx)
        val host = p.getString("host", null)
        val token = p.getString("token", null)
        if (host != null && token != null) Creds(host, token) else null
    }.getOrNull()

    fun savePairing(ctx: Context, c: Creds) {
        secure(ctx).edit { putString("host", c.host).putString("token", c.token) }
        plain(ctx).edit { putBoolean("paired", true).putBoolean("repair", false).remove("summary").remove("outbox") }
    }

    fun clear(ctx: Context) {
        runCatching { secure(ctx).edit { clear() } }
        plain(ctx).edit { clear() }
    }

    fun isPaired(ctx: Context) = plain(ctx).getBoolean("paired", false)
    fun needsRepair(ctx: Context) = plain(ctx).getBoolean("repair", false)
    fun setNeedsRepair(ctx: Context, v: Boolean) = plain(ctx).edit { putBoolean("repair", v) }

    /** Site address for "open Daybeat" taps; not secret, so widgets need no keystore. */
    fun host(ctx: Context): String? = plain(ctx).getString("host_public", null)
    fun savePublicHost(ctx: Context, host: String) = plain(ctx).edit { putString("host_public", host) }

    // ---- cached summary ---------------------------------------------------
    @Synchronized
    fun summary(ctx: Context): Summary? =
        plain(ctx).getString("summary", null)?.let { runCatching { SummaryJson.parse(it) }.getOrNull() }

    @Synchronized
    fun saveSummary(ctx: Context, s: Summary) = plain(ctx).edit { putString("summary", SummaryJson.toJson(s).toString()) }

    /** Read-modify-write under one lock so two quick taps never lose each other's change. */
    @Synchronized
    fun update(ctx: Context, f: (Summary) -> Summary): Summary? {
        val cur = summary(ctx) ?: return null
        return f(cur).also { saveSummary(ctx, it) }
    }

    @Synchronized
    fun merge(ctx: Context, incoming: Summary): Summary =
        SummaryJson.merge(summary(ctx), incoming).also { saveSummary(ctx, it) }

    // ---- outbox: taps waiting to reach the server --------------------------
    @Synchronized
    fun outboxAdd(ctx: Context, item: Pending) {
        val arr = readOutbox(ctx)
        arr.put(JSONObject().put("id", item.id).put("path", item.path).put("body", item.body))
        plain(ctx).edit { putString("outbox", arr.toString()) }
    }

    @Synchronized
    fun outboxPeek(ctx: Context): Pending? = readOutbox(ctx).let { a ->
        if (a.length() == 0) null else a.getJSONObject(0).let { Pending(it.getString("id"), it.getString("path"), it.getString("body")) }
    }

    @Synchronized
    fun outboxRemove(ctx: Context, id: String) {
        val a = readOutbox(ctx)
        val keep = JSONArray()
        for (i in 0 until a.length()) if (a.getJSONObject(i).getString("id") != id) keep.put(a.getJSONObject(i))
        plain(ctx).edit { putString("outbox", keep.toString()) }
    }

    @Synchronized
    fun outboxSize(ctx: Context) = readOutbox(ctx).length()

    private fun readOutbox(ctx: Context): JSONArray =
        runCatching { JSONArray(plain(ctx).getString("outbox", "[]")) }.getOrDefault(JSONArray())
}
