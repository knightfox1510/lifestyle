package app.hearth.widgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.hearth.widgets.data.Api
import app.hearth.widgets.data.ApiError
import app.hearth.widgets.data.Creds
import app.hearth.widgets.data.Pairing
import app.hearth.widgets.data.Store
import app.hearth.widgets.model.SummaryJson
import app.hearth.widgets.sync.Scheduler
import app.hearth.widgets.alarm.AlarmScheduler
import app.hearth.widgets.alarm.AlarmSettingsCard
import app.hearth.widgets.health.HealthCard
import app.hearth.widgets.alarm.AlarmStore
import app.hearth.widgets.widget.GroceryWidgetReceiver
import app.hearth.widgets.widget.HearthWidgets
import app.hearth.widgets.widget.QuickLogWidgetReceiver
import app.hearth.widgets.widget.TodayWidgetReceiver
import app.hearth.widgets.widget.NextUpWidgetReceiver
import app.hearth.widgets.widget.DayArcWidgetReceiver
import app.hearth.widgets.widget.CaloriesWidgetReceiver
import app.hearth.widgets.widget.BodyWidgetReceiver
import app.hearth.widgets.widget.CookingWidgetReceiver
import app.hearth.widgets.widget.FitnessWidgetReceiver
import app.hearth.widgets.widget.ComingUpWidgetReceiver
import app.hearth.widgets.widget.MeetingsWidgetReceiver
import app.hearth.widgets.widget.WaterWidgetReceiver
import app.hearth.widgets.ringer.SoundModeTile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    private var linked by mutableStateOf<Creds?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        linked = Pairing.fromLink(intent?.data)
        setContent { HearthTheme { Screen(linked) { linked = null } } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        Pairing.fromLink(intent.data)?.let { linked = it }
    }
}

@Composable
fun HearthTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val scheme = if (dark) darkColorScheme(primary = Color(0xFF5FC4A5), onPrimary = Color(0xFF06140F), background = Color(0xFF0B0B0A), surface = Color(0xFF141413), onSurface = Color(0xFFF2F1EE), onBackground = Color(0xFFF2F1EE))
    else lightColorScheme(primary = Color(0xFF1F7A63), onPrimary = Color.White, background = Color(0xFFFBFBFA), surface = Color.White, onSurface = Color(0xFF0D0D0C), onBackground = Color(0xFF0D0D0C))
    MaterialTheme(colorScheme = scheme) { Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background, content = content) }
}

@Composable
private fun Screen(link: Creds?, consumeLink: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var paired by remember { mutableStateOf(Store.isPaired(ctx)) }
    var host by remember(link) { mutableStateOf(link?.host ?: "") }
    var token by remember(link) { mutableStateOf(link?.token ?: "") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var who by remember { mutableStateOf(Store.summary(ctx)?.name) }

    fun pair() {
        val h = Pairing.normalizeHost(host)
        val t = token.trim()
        if (h == null) { error = "Enter your Daybeat address, like https://hearth.example.com"; return }
        if (!Pairing.looksLikeToken(t)) { error = "That key doesn't look right. Copy it again from Settings → Phone alarms & widgets."; return }
        busy = true; error = null
        scope.launch {
            val c = Creds(h, t)
            try {
                val s = withContext(Dispatchers.IO) { SummaryJson.parse(Api.get(c, "/api/widget/summary")) }
                withContext(Dispatchers.IO) {
                    Store.savePairing(ctx, c)
                    Store.savePublicHost(ctx, h)
                    Store.merge(ctx, s)
                }
                Scheduler.ensurePeriodic(ctx)
                Scheduler.refreshAt(ctx, s.refreshAt)
                HearthWidgets.updateAll(ctx)
                who = s.name; paired = true; token = ""; consumeLink()
            } catch (e: ApiError) {
                error = when {
                    e.unauthorized -> "Daybeat didn't accept that key. It may have been removed."
                    e.status == 0 -> "Couldn't reach Daybeat. Check the address and your connection."
                    else -> e.message ?: "Something went wrong"
                }
            } finally { busy = false }
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Spacer(Modifier.height(24.dp))
        Text("Alarms & widgets", style = MaterialTheme.typography.headlineMedium)
        Text(
            if (paired) "Paired${who?.let { " as $it" } ?: ""}. Alarms are below; your widgets update by themselves." else "Pair once to get medicine alarms that ring even on silent, and water, doses and groceries on your home screen.",
            style = MaterialTheme.typography.bodyMedium,
        )

        if (!paired) {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("In Daybeat open Settings → Phone alarms & widgets → Pair this phone, then tap “Open in the widget app”. Or type them here.", style = MaterialTheme.typography.bodySmall)
                    OutlinedTextField(host, { host = it }, label = { Text("Daybeat address") }, singleLine = true, modifier = Modifier.fillMaxWidth(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
                    OutlinedTextField(token, { token = it }, label = { Text("Key (starts with hw_)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
                    Button(onClick = { pair() }, enabled = !busy, modifier = Modifier.fillMaxWidth().height(52.dp)) { Text(if (busy) "Checking…" else if (link != null) "Pair this phone" else "Pair") }
                }
            }
        } else {
            AlarmSettingsCard()
            HealthCard()
            SoundModeCard()
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Add a widget", style = MaterialTheme.typography.titleMedium)
                    Text("Your launcher asks where to put it. You can also touch and hold the home screen → Widgets → Daybeat.", style = MaterialTheme.typography.bodySmall)
                    PinButton("Today (4×2)", TodayWidgetReceiver::class.java)
                    PinButton("Water (2×2)", WaterWidgetReceiver::class.java)
                    PinButton("Groceries (2×3)", GroceryWidgetReceiver::class.java)
                    PinButton("Quick log strip (4×1)", QuickLogWidgetReceiver::class.java)
                    PinButton("Next up list (4×2)", NextUpWidgetReceiver::class.java)
                    PinButton("Day timeline (4×2)", DayArcWidgetReceiver::class.java)
                    PinButton("Food and calories (2×2)", CaloriesWidgetReceiver::class.java)
                    PinButton("Body: weight, steps, sleep (2×2)", BodyWidgetReceiver::class.java)
                    PinButton("Cooking and pantry (4×2)", CookingWidgetReceiver::class.java)
                    PinButton("Workouts Done / Skip (4×2)", FitnessWidgetReceiver::class.java)
                    PinButton("Coming up (4×2)", ComingUpWidgetReceiver::class.java)
                    PinButton("Meetings (4×2)", MeetingsWidgetReceiver::class.java)
                }
            }
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Keep them fresh on Samsung", style = MaterialTheme.typography.titleMedium)
                    Text("Samsung can put apps to sleep and stop background updates. Set Battery to “Unrestricted” for this app, and remove it from “Sleeping apps” and “Deep sleeping apps”.", style = MaterialTheme.typography.bodySmall)
                    OutlinedButton(onClick = { ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}"))) }, modifier = Modifier.fillMaxWidth().height(48.dp)) { Text("Open app battery settings") }
                    val pm = ctx.getSystemService(PowerManager::class.java)
                    Text(if (pm.isIgnoringBatteryOptimizations(ctx.packageName)) "Battery: unrestricted ✓" else "Battery: optimised. Updates may be delayed.", style = MaterialTheme.typography.bodySmall)
                }
            }
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("This phone", style = MaterialTheme.typography.titleMedium)
                    Text(if (Store.needsRepair(ctx)) "Daybeat no longer accepts this key. Remove it and pair again." else "Medicine names are shown or hidden from Settings → Phone alarms & widgets in Daybeat.", style = MaterialTheme.typography.bodySmall)
                    OutlinedButton(
                        onClick = {
                            scope.launch {
                                AlarmScheduler.cancelAll(ctx)
                                withContext(Dispatchers.IO) { Store.clear(ctx); AlarmStore.clear(ctx) }
                                Scheduler.cancelAll(ctx); app.hearth.widgets.health.HealthWorker.cancel(ctx); HearthWidgets.updateAll(ctx)
                                paired = false; who = null
                            }
                        },
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                    ) { Text("Unpair this phone") }
                }
            }
        }
    }
}

@Composable
private fun SoundModeCard() {
    val ctx = LocalContext.current
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Sound mode button", style = MaterialTheme.typography.titleMedium)
            Text("A button in the pull-down panel that goes Ring → Vibrate → Silent. Or add it yourself: pull down twice, edit the buttons, and drag in “Sound mode”.", style = MaterialTheme.typography.bodySmall)
            if (SoundModeTile.canOffer) OutlinedButton(onClick = { SoundModeTile.offer(ctx) }, modifier = Modifier.fillMaxWidth().height(48.dp)) { Text("Add to the pull-down panel") }
        }
    }
}

@Composable
private fun PinButton(label: String, receiver: Class<*>) {
    val ctx = LocalContext.current
    OutlinedButton(
        onClick = {
            val mgr = AppWidgetManager.getInstance(ctx)
            if (mgr.isRequestPinAppWidgetSupported) mgr.requestPinAppWidget(ComponentName(ctx, receiver), null, null)
        },
        modifier = Modifier.fillMaxWidth().height(48.dp),
    ) { Text(label) }
}
