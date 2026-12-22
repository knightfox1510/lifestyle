package app.hearth.widgets

import android.net.Uri
import app.hearth.widgets.data.Store
import com.google.androidbrowserhelper.trusted.LauncherActivity

/**
 * The app itself: Hearth full-screen, through Chrome (a Trusted Web Activity), so it's exactly the
 * web app at the same speed, with no address bar once the site vouches for this app
 * (/.well-known/assetlinks.json). Widgets open a page here with `?path=` or a full https link.
 */
class HearthActivity : LauncherActivity() {
    override fun getLaunchingUrl(): Uri {
        val host = (Store.host(this) ?: DEFAULT_HOST).trimEnd('/')
        val data = intent?.data
        // A link into Hearth (from a widget or a shared URL) opens that page; anything else opens Today.
        val path = when {
            data != null && data.scheme == "https" && host.endsWith(data.host ?: "?") -> (data.encodedPath ?: "/") + (data.encodedQuery?.let { "?$it" } ?: "")
            else -> intent?.getStringExtra(EXTRA_PATH) ?: "/"
        }
        return Uri.parse(host + if (path.startsWith("/")) path else "/$path")
    }

    companion object {
        const val DEFAULT_HOST = "https://hearth-nine-lake.vercel.app"
        const val EXTRA_PATH = "path"
    }
}
