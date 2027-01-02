package app.hearth.widgets.ringer

import android.app.Activity
import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.size
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.hearth.widgets.R
import app.hearth.widgets.widget.Pal
import kotlinx.coroutines.runBlocking

private fun current(ctx: Context) = SoundMode.of(ctx.getSystemService(AudioManager::class.java).ringerMode)

/** What the button shows. State, so a widget that is already drawing notices a change. */
private val shown = mutableStateOf(SoundMode.RING)

private suspend fun redraw(ctx: Context) {
    shown.value = current(ctx)
    SoundModeWidget().updateAll(ctx)
}

/** One button on the home screen: shows the sound mode and moves to the next one. Needs no pairing. */
class SoundModeWidget : GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        shown.value = current(context)
        provideContent {
            val mode = shown.value
            val (icon, tint, back) = when (mode) {
                SoundMode.RING -> Triple(R.drawable.ic_ring, Pal.onAccent, Pal.accent)
                SoundMode.VIBRATE -> Triple(R.drawable.ic_vibrate, Pal.accent, Pal.accentSoft)
                SoundMode.SILENT -> Triple(R.drawable.ic_silent, Pal.muted, Pal.surface2)
            }
            Column(
                modifier = GlanceModifier.fillMaxSize().appWidgetBackground().background(back).cornerRadius(26.dp)
                    .clickable(actionStartActivity(Intent(context, SoundModeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)))
                    .semantics { contentDescription = "Sound mode: ${mode.label}. Tap for ${mode.next().label}." },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Image(provider = ImageProvider(icon), contentDescription = null, colorFilter = ColorFilter.tint(tint), modifier = GlanceModifier.size(30.dp))
                Text(mode.label, style = TextStyle(color = tint, fontSize = 12.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            }
        }
    }
}

class SoundModeWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = SoundModeWidget()

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        SoundModeWatcher.watch(context)
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        SoundModeWatcher.stop(context)
    }
}

/**
 * The tap. An invisible activity, because Android lets an activity (not a background job) open the
 * "Do Not Disturb access" screen, which Silent needs the first time.
 */
class SoundModeActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val notifications = getSystemService(NotificationManager::class.java)
        if (!notifications.isNotificationPolicyAccessGranted) {
            Toast.makeText(this, "Allow Do Not Disturb access for Daybeat, then tap the button again", Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
        } else {
            val next = current(this).next()
            try {
                getSystemService(AudioManager::class.java).ringerMode = next.ringer
            } catch (e: SecurityException) {
                Toast.makeText(this, "Your phone didn't allow changing the sound mode", Toast.LENGTH_LONG).show()
            }
            val app = applicationContext
            runBlocking { redraw(app) }
        }
        finish()
    }
}

/** Keeps the button right when the mode is changed elsewhere (volume keys, quick settings). */
class SoundModeWatcher(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        redraw(applicationContext)
        // A content trigger fires once: ask again, after this run.
        watch(applicationContext, ExistingWorkPolicy.APPEND_OR_REPLACE)
        return Result.success()
    }

    companion object {
        private const val NAME = "sound-mode-watch"

        fun watch(ctx: Context, policy: ExistingWorkPolicy = ExistingWorkPolicy.KEEP) {
            val changed = Constraints.Builder()
                .addContentUriTrigger(Settings.Global.getUriFor("mode_ringer"), false)
                .build()
            WorkManager.getInstance(ctx).enqueueUniqueWork(NAME, policy, OneTimeWorkRequestBuilder<SoundModeWatcher>().setConstraints(changed).build())
        }

        fun stop(ctx: Context) {
            WorkManager.getInstance(ctx).cancelUniqueWork(NAME)
        }
    }
}
