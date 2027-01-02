package app.hearth.widgets.ringer

import android.app.NotificationManager
import android.app.PendingIntent
import android.app.StatusBarManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.drawable.Icon
import android.media.AudioManager
import android.os.Build
import android.provider.Settings
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.widget.Toast
import app.hearth.widgets.R

private fun SoundMode.icon() = when (this) {
    SoundMode.RING -> R.drawable.ic_ring
    SoundMode.VIBRATE -> R.drawable.ic_vibrate
    SoundMode.SILENT -> R.drawable.ic_silent
}

/**
 * The button in the pull-down panel: shows the sound mode and moves to the next one (Ring, Vibrate, Silent).
 * Needs no pairing. Silent counts as Do Not Disturb, so Android asks you to allow that once.
 */
class SoundModeTile : TileService() {
    private val changed = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = draw()
    }
    private var listening = false

    private val audio get() = getSystemService(AudioManager::class.java)
    private fun current() = SoundMode.of(audio.ringerMode)

    /** The panel is open: stay right while the mode is changed with the volume keys. */
    override fun onStartListening() {
        if (!listening) {
            registerReceiver(changed, IntentFilter(AudioManager.RINGER_MODE_CHANGED_ACTION))
            listening = true
        }
        draw()
    }

    override fun onStopListening() {
        if (listening) {
            unregisterReceiver(changed)
            listening = false
        }
    }

    override fun onClick() {
        if (!getSystemService(NotificationManager::class.java).isNotificationPolicyAccessGranted) return askForAccess()
        val next = current().next()
        try {
            audio.ringerMode = next.ringer
        } catch (e: SecurityException) {
            Toast.makeText(this, "Your phone didn't allow changing the sound mode", Toast.LENGTH_LONG).show()
        }
        draw()
    }

    private fun draw() {
        val tile = qsTile ?: return
        val mode = current()
        tile.label = mode.label
        tile.icon = Icon.createWithResource(this, mode.icon())
        tile.state = if (mode == SoundMode.RING) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.contentDescription = "Sound mode: ${mode.label}. Tap for ${mode.next().label}."
        tile.updateTile()
    }

    private fun askForAccess() {
        Toast.makeText(this, "Allow Do Not Disturb access for Daybeat, then tap the button again", Toast.LENGTH_LONG).show()
        val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE))
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(intent)
        }
    }

    companion object {
        /** Android 13+ can offer to add the button to the panel; before that you drag it in yourself. */
        val canOffer = Build.VERSION.SDK_INT >= 33

        fun offer(ctx: Context) {
            if (Build.VERSION.SDK_INT < 33) return
            ctx.getSystemService(StatusBarManager::class.java).requestAddTileService(
                ComponentName(ctx, SoundModeTile::class.java), "Sound mode", Icon.createWithResource(ctx, R.drawable.ic_ring), ctx.mainExecutor,
            ) { result ->
                if (result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED) Toast.makeText(ctx, "Already in your pull-down panel", Toast.LENGTH_SHORT).show()
            }
        }
    }
}
