package app.hearth.widgets.alarm

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Each thing Android must allow before an app may ring like an alarm, and whether it's allowed now. */
private data class Perm(val label: String, val hint: String, val ok: Boolean, val open: (() -> Unit)?)

private fun perms(ctx: Context, askNotifications: () -> Unit): List<Perm> {
    val nm = ctx.getSystemService(NotificationManager::class.java)
    val am = ctx.getSystemService(AlarmManager::class.java)
    val pm = ctx.getSystemService(PowerManager::class.java)
    val pkg = Uri.parse("package:${ctx.packageName}")
    val start = { i: Intent -> runCatching { ctx.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }; Unit }
    val notifications = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    return listOf(
        Perm("Notifications", "Alarms arrive as notifications first", notifications && nm.areNotificationsEnabled(), if (notifications) ({ start(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName)) }) else askNotifications),
        Perm("Alarms & reminders", "Rings at the exact minute", am.canScheduleExactAlarms(), { start(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, pkg)) }),
        Perm("Full-screen alerts", "Shows over the lock screen, like the clock app", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent(), if (Build.VERSION.SDK_INT >= 34) ({ start(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, pkg)) }) else null),
        Perm("Display over other apps", "Takes over the screen while you're using the phone", Settings.canDrawOverlays(ctx), { start(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg)) }),
        Perm("Battery: unrestricted", "Stops the phone putting Daybeat to sleep", pm.isIgnoringBatteryOptimizations(ctx.packageName), { start(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg)) }),
    )
}

private val KINDS = listOf(
    "dose" to ("Medicine doses" to "At each dose time; doses due together ring once"),
    "supp" to ("Supplements" to "At each supplement's time; joins a medicine alarm at the same minute"),
    "dose_change" to ("Dose changes" to "20:00 the evening before a dose cycle changes"),
    "fast" to ("Fasting for a test" to "When to stop eating, never at night"),
    "leave" to ("Leave for a test" to "45 minutes before a test with a time"),
    "class" to ("Leave for a class" to "Your class reminder time, or 30 minutes before"),
)

@Composable
fun AlarmSettingsCard() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var s by remember { mutableStateOf(AlarmStore.settings(ctx)) }
    var tick by remember { mutableIntStateOf(0) }
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) tick++ }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs) }
    }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { tick++ }
    fun save(v: AlarmSettings) {
        s = v
        AlarmStore.saveSettings(ctx, v)
        if (v.on) scope.launch { AlarmScheduler.refresh(ctx); AlarmScheduler.apply(ctx); tick++ } else AlarmScheduler.cancelAll(ctx)
    }
    @Suppress("UNUSED_EXPRESSION") tick
    val list = perms(ctx) { if (Build.VERSION.SDK_INT >= 33) ask.launch(Manifest.permission.POST_NOTIFICATIONS) }
    val next = AlarmStore.alarms(ctx).filter { s.rings(it) && it.at > System.currentTimeMillis() && it.id !in AlarmStore.answered(ctx) }.minByOrNull { it.at }

    Card(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Alarms", style = MaterialTheme.typography.titleMedium)
                    Text("Ring like an alarm, even on silent. Anything not ticked stays a normal notification.", style = MaterialTheme.typography.bodySmall)
                }
                Switch(s.on, { save(s.copy(on = it)) })
            }
            if (s.on) {
                list.forEach { p ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text((if (p.ok) "✓ " else "• ") + p.label, style = MaterialTheme.typography.bodyMedium)
                            Text(p.hint, style = MaterialTheme.typography.bodySmall)
                        }
                        if (!p.ok && p.open != null) Button(onClick = p.open) { Text("Allow") }
                    }
                }
                if (Build.MANUFACTURER.lowercase() in setOf("xiaomi", "redmi", "poco", "oppo", "vivo", "realme", "oneplus", "samsung")) {
                    Text("On ${Build.MANUFACTURER} phones also turn on Autostart (or remove Daybeat from Sleeping apps on Samsung) in this app's settings, or alarms may not ring.", style = MaterialTheme.typography.bodySmall)
                    OutlinedButton(onClick = { ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))) }, modifier = Modifier.fillMaxWidth()) { Text("Open app settings") }
                }
                Text("Ring as an alarm", style = MaterialTheme.typography.labelLarge)
                KINDS.forEach { (key, t) ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(t.first, style = MaterialTheme.typography.bodyMedium)
                            Text(t.second, style = MaterialTheme.typography.bodySmall)
                        }
                        Checkbox(key in s.kinds, { on -> save(s.copy(kinds = if (on) s.kinds + key else s.kinds - key)) })
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Family alerts", style = MaterialTheme.typography.bodyMedium)
                        Text("Items family chose to ring on your phone too, such as an important medicine", style = MaterialTheme.typography.bodySmall)
                    }
                    Switch(s.family, { save(s.copy(family = it)) })
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Read it aloud", style = MaterialTheme.typography.bodyMedium)
                        Text("Says what it's for between rings, in your Daybeat language", style = MaterialTheme.typography.bodySmall)
                    }
                    Switch(s.readAloud, { save(s.copy(readAloud = it)) })
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Wake-up alarm", style = MaterialTheme.typography.bodyMedium)
                        Text("Says what's first today", style = MaterialTheme.typography.bodySmall)
                    }
                    Switch(s.wakeOn, { save(s.copy(wakeOn = it)) })
                }
                if (s.wakeOn) {
                    Text("Weekdays", style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("06:00", "06:30", "07:00", "07:30", "08:00").forEach { t -> FilterChip(s.wakeWeekday == t, { save(s.copy(wakeWeekday = t)) }, label = { Text(t) }) }
                    }
                    Text("Saturday and Sunday", style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("07:00", "07:30", "08:00", "08:30", "09:00").forEach { t -> FilterChip(s.wakeWeekend == t, { save(s.copy(wakeWeekend = t)) }, label = { Text(t) }) }
                    }
                }
                Text("If there's no answer, ring", style = MaterialTheme.typography.labelLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(1, 3, 5).forEach { n -> FilterChip(s.rings == n, { save(s.copy(rings = n)) }, label = { Text(if (n == 1) "Once" else "$n times") }) }
                }
                Text("Snooze and repeat every", style = MaterialTheme.typography.labelLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(5, 10, 15).forEach { n -> FilterChip(s.snoozeMinutes == n, { save(s.copy(snoozeMinutes = n)) }, label = { Text("$n min") }) }
                }
                Text("Unwell? Hand your medicine alarms to family for a few days in Daybeat → Settings → Notifications.", style = MaterialTheme.typography.bodySmall)
                Text("To tell family when a dose is still not taken, turn on “Tell family if a dose is late” in Daybeat → Settings → Notifications.", style = MaterialTheme.typography.bodySmall)
                Text(next?.let { "Next alarm: " + SimpleDateFormat("EEE HH:mm", Locale.getDefault()).format(Date(it.at)) + " · " + it.title } ?: "No alarms in the next two days.", style = MaterialTheme.typography.bodySmall)
                OutlinedButton(
                    onClick = { AlarmScheduler.set(ctx, AlarmReceiver.TEST_ID, System.currentTimeMillis() + 10_000, 0) },
                    enabled = list.take(2).all { it.ok },
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                ) { Text("Ring a test alarm in 10 seconds") }
            }
        }
    }
}
