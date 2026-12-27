package app.hearth.widgets.health

import android.content.Intent
import android.net.Uri
import android.text.format.DateUtils
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.launch

/**
 * Steps, sleep and heart data from Health Connect (what Zepp writes there), read by this app and sent to Daybeat:
 * connect, see when it last synced and from which apps, sync now. Opening the app syncs too.
 */
@Composable
fun HealthCard() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var tick by remember { mutableIntStateOf(0) }
    var granted by remember { mutableStateOf<Set<String>>(emptySet()) }
    var background by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) tick++ }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs) }
    }
    val available = HealthSync.available(ctx)
    val connected = granted.any { it in HealthSync.readPermissions }
    fun syncNow(days: Int = 7) = scope.launch {
        busy = true
        message = when (val r = HealthSync.run(ctx, maxOf(days, HealthStatus.catchUpDays(ctx)), foreground = true)) {
            is HealthSync.Outcome.Sent -> if (r.days == 0) "Nothing in Health Connect yet. Open Zepp so it syncs your band." else "Sent ${r.days} days${if (r.sources.isNotEmpty()) " from ${r.sources.joinToString()}" else ""}."
            is HealthSync.Outcome.Failed -> r.message
            HealthSync.Outcome.NotConnected -> null
        }
        busy = false
        tick++
    }
    val ask = rememberLauncherForActivityResult(PermissionController.createRequestPermissionResultContract()) { got ->
        if (got.any { it in HealthSync.readPermissions }) {
            HealthWorker.schedule(ctx)
            syncNow(30) // the last 30 days, the most Health Connect gives a newly connected app
        }
        tick++
    }
    LaunchedEffect(tick) {
        if (!available) return@LaunchedEffect
        granted = HealthSync.granted(ctx)
        background = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND in granted
        // Opening the app is a sync too (the only one, where background reading isn't allowed): at most hourly.
        if (granted.any { it in HealthSync.readPermissions } && System.currentTimeMillis() - HealthStatus.lastSuccess(ctx) > 60 * 60_000L && !busy) {
            HealthWorker.schedule(ctx)
            syncNow()
        }
    }

    Card(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Steps, sleep & heart (Health Connect)", style = MaterialTheme.typography.titleMedium)
            when {
                !available -> {
                    Text(
                        if (HealthSync.needsUpdate(ctx)) "Health Connect needs an update before Daybeat can read it." else "Health Connect isn't on this phone. On Android 13 and older it's an app from the Play Store.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Button(onClick = { runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }) { Text("Get Health Connect") }
                }
                !connected -> {
                    Text("Read your Amazfit (Zepp) steps, sleep, heart rate and workouts straight from Health Connect, every few hours. No exports or scripts.", style = MaterialTheme.typography.bodySmall)
                    Text("First, in Zepp: Profile → Add accounts → Health Connect, and allow everything.", style = MaterialTheme.typography.bodySmall)
                    Button(onClick = { scope.launch { ask.launch(HealthSync.permissionsToRequest(ctx)) } }, modifier = Modifier.fillMaxWidth().height(48.dp)) { Text("Connect Health Connect") }
                }
                else -> {
                    val last = HealthStatus.lastSuccess(ctx)
                    val sources = HealthStatus.sources(ctx)
                    val day = HealthStatus.lastDataDay(ctx)
                    Text(
                        (if (last > 0) "Last synced " + DateUtils.getRelativeTimeSpanString(last, System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS) else "Not synced yet") +
                            (if (sources.isNotEmpty()) " · from ${sources.joinToString()}" else ""),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    if (day != null) Text("Newest data: ${if (day == java.time.LocalDate.now()) "today" else day.toString()}", style = MaterialTheme.typography.bodySmall)
                    if (sources.isNotEmpty() && "Zepp" !in sources) Text("Nothing from Zepp yet. In Zepp: Profile → Add accounts → Health Connect, and allow everything.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                    Text(
                        if (background) "Syncs every few hours in the background, and when you open this app." else "This phone only lets apps read Health Connect while they're open, so it syncs when you open this app.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    val missing = HealthSync.READ.filterValues { HealthPermission.getReadPermission(it) !in granted }.keys
                    if (missing.isNotEmpty()) Text("Not allowed: ${missing.joinToString { it.replace('_', ' ') }}.", style = MaterialTheme.typography.bodySmall)
                    HealthStatus.lastError(ctx)?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
                    message?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { syncNow() }, enabled = !busy) { Text(if (busy) "Syncing…" else "Sync now") }
                        OutlinedButton(onClick = { scope.launch { ask.launch(HealthSync.permissionsToRequest(ctx)) } }) { Text("Choose data") }
                    }
                    OutlinedButton(onClick = { runCatching { ctx.startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }, modifier = Modifier.fillMaxWidth()) { Text("Open Health Connect") }
                }
            }
        }
    }
}
