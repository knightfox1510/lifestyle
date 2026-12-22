package app.hearth.widgets

import android.net.Uri
import app.hearth.widgets.data.Store
import com.google.androidbrowserhelper.trusted.LauncherActivity

/**
 * The app itself: Daybeat full-screen, through Chrome (a Trusted Web Activity), so it's exactly the
 * web app at the same speed, with no address bar once the site vouches for this app
 * (/.well-known/assetlinks.json). Widgets open a page here with `?path=` or a full https link.
 */
class HearthActivity : LauncherActivity() {
    override fun getLaunchingUrl(): Uri {
        val host = (Store.host(this) ?: DEFAULT_HOST).trimEnd('/')
        val data = intent?.data
        // A link into Daybeat (from a widget or a shared URL) opens that page; anything else opens Today.
        val path = when {
            data != null && data.scheme == "https" && host.endsWith(data.host ?: "?") -> (data.encodedPath ?: "/") + (data.encodedQuery?.let { "?$it" } ?: "")
            else -> intent?.getStringExtra(EXTRA_PATH) ?: "/"
        }
        // The site learns which app build this is, to say when a newer one is out.
        val version = runCatching { packageManager.getPackageInfo(packageName, 0).longVersionCode }.getOrDefault(0L)
        return Uri.parse(host + (if (path.startsWith("/")) path else "/$path")).buildUpon().appendQueryParameter("hearth_app", version.toString()).build()
    }

    companion object {
        const val DEFAULT_HOST = "https://hearth-nine-lake.vercel.app"
        const val EXTRA_PATH = "path"
    }
}
