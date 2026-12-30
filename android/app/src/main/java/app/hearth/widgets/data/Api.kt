package app.hearth.widgets.data

import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

/** [status] 0 means the network itself failed. */
class ApiError(val status: Int, message: String) : Exception(message) {
    /** Worth trying again later: offline, rate limited or a server hiccup. */
    val retryable get() = status == 0 || status == 429 || status >= 500
    val unauthorized get() = status == 401
}

object Api {
    fun get(c: Creds, path: String): JSONObject = call(c, "GET", path, null)
    /** [readMs]: how long to wait for the answer; longer for big uploads the server has work to do on. */
    fun post(c: Creds, path: String, body: String, readMs: Int = 12_000): JSONObject = call(c, "POST", path, body, readMs)

    private fun call(c: Creds, method: String, path: String, body: String?, readMs: Int = 12_000): JSONObject {
        val conn = URL(c.host.trimEnd('/') + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method
            conn.connectTimeout = 8_000
            conn.readTimeout = readMs
            conn.setRequestProperty("Authorization", "Bearer ${c.token}")
            conn.setRequestProperty("Accept", "application/json")
            conn.setRequestProperty("User-Agent", "HearthWidgets/1.0")
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toByteArray()) }
            }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code in 200..299) return JSONObject(text)
            val msg = runCatching { JSONObject(text).optString("error") }.getOrNull().orEmpty().ifBlank { "HTTP $code" }
            throw ApiError(code, msg)
        } catch (e: IOException) {
            throw ApiError(0, if (e is java.net.SocketTimeoutException) "Daybeat took too long to answer. Try Sync now again." else e.message ?: "No connection")
        } finally {
            conn.disconnect()
        }
    }
}

/** Reads what the Settings page hands over: hearth-widget://pair?host=…&token=… */
object Pairing {
    /** https only: the token must never travel in the clear. Returns null if it isn't a usable address. */
    fun normalizeHost(raw: String): String? {
        var h = raw.trim().trimEnd('/')
        if (h.isEmpty()) return null
        if (!h.contains("://")) h = "https://$h"
        val uri = runCatching { URI(h) }.getOrNull() ?: return null
        if (uri.scheme != "https" || uri.host.isNullOrBlank()) return null
        return "https://${uri.host}${if (uri.port > 0 && uri.port != 443) ":${uri.port}" else ""}"
    }

    fun looksLikeToken(t: String) = t.startsWith("hw_") && t.length in 30..120 && t.all { it.isLetterOrDigit() || it == '_' || it == '-' }

    fun fromLink(uri: android.net.Uri?): Creds? {
        if (uri == null || uri.scheme != "hearth-widget" || uri.host != "pair") return null
        val host = normalizeHost(uri.getQueryParameter("host").orEmpty()) ?: return null
        val token = uri.getQueryParameter("token").orEmpty().trim()
        return if (looksLikeToken(token)) Creds(host, token) else null
    }
}
