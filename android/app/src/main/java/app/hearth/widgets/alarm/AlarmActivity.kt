package app.hearth.widgets.alarm

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.width
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val Ink = Color(0xFF14120F)
private val Paper = Color(0xFFF3EEE3)
private val Muted = Color(0xFFA8A396)
private val Mint = Color(0xFF5FC4A5)
private val Chip = Color(0xFF2F2C27)
private val Amber = Color(0xFFF0B45A)
/** Supplements get a warm accent, medicines the mint one. */
private val Honey = Color(0xFFE9C46A)

/** The alarm, full screen and over the lock screen: what to take, and Taken / Snooze / Skip in reach of a thumb. */
class AlarmActivity : ComponentActivity() {
    private var sound: AlarmSound? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        getSystemService(KeyguardManager::class.java)?.requestDismissKeyguard(this, null)
        val id = intent.getStringExtra(AlarmScheduler.EXTRA_ID) ?: return finish()
        val alarm = AlarmStore.find(this, id) ?: if (id == AlarmReceiver.TEST_ID) AlarmReceiver.testAlarm() else return finish()
        val lang = AlarmStore.lang(this)
        setContent { AlarmScreen(alarm, lang) { verb, only -> answer(id, verb, only) } }
        // This screen plays the sound itself, so it can pause to say what the alarm is for.
        Ringer.quiet(this, alarm)
        val settings = AlarmStore.settings(this)
        sound = AlarmSound(this, if (settings.readAloud) alarm.speak.ifBlank { null } else null, AlarmStore.lang(this)).also { it.start() }
    }

    override fun onDestroy() {
        sound?.release()
        super.onDestroy()
    }

    private fun answer(id: String, verb: String, only: Set<String>?) {
        kotlinx.coroutines.MainScope().launch {
            AlarmActions.answer(applicationContext, id, verb, only)
            finish()
        }
    }

    // A volume key quietens it (the alarm keeps its next ring), like the clock app.
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
            sound?.stop()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    companion object {
        fun openIntent(ctx: Context, id: String) = Intent(ctx, AlarmActivity::class.java)
            .putExtra(AlarmScheduler.EXTRA_ID, id)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION or Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS)
    }
}

@Composable
private fun AlarmScreen(a: Alarm, lang: String, onAnswer: (String, Set<String>?) -> Unit) {
    val scope = rememberCoroutineScope()
    val tr = { text: String, vars: Array<Pair<String, Any>> -> AlarmText.t(lang, text, *vars) }
    fun t(text: String, vararg vars: Pair<String, Any>) = tr(text, arrayOf(*vars))
    val now = Date()
    // Every dose starts ticked; tap one to leave it out of Taken.
    var ticked by remember { mutableStateOf(a.items.map { it.key }.toSet()) }
    var snoozing by remember { mutableStateOf(false) }
    val meds = a.items.filter { !it.supp }
    val supps = a.items.filter { it.supp }
    val accent = if (a.kind == "supp" || (meds.isEmpty() && supps.isNotEmpty())) Honey else Mint
    val late = AlarmText.lateMinutes(a.at, now.time)
    Column(
        Modifier.fillMaxSize().background(Ink).padding(horizontal = 24.dp, vertical = 40.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(SimpleDateFormat("EEEE d MMMM", Locale.getDefault()).format(now), color = Muted, fontSize = 15.sp)
        Text(SimpleDateFormat("HH:mm", Locale.getDefault()).format(now), color = Paper, fontSize = 64.sp, fontWeight = FontWeight.Medium)
        if (late != null && a.time.isNotEmpty()) Text(t("Due {time} · {n} min late", "time" to a.time, "n" to late), color = Amber, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        Spacer(Modifier.height(20.dp))
        Box(Modifier.size(104.dp).clip(CircleShape).background(accent), contentAlignment = Alignment.Center) {
            val first = a.items.firstOrNull()
            if (a.isDose && first != null) PillDrawing(first.shape, first.color, 72.dp)
            else Text(when (a.kind) { "fast" -> "🍽"; "leave", "class" -> "🚶"; "dose_change" -> "↕"; "wake" -> "☀"; "family" -> "♥"; else -> "⏰" }, fontSize = 44.sp)
        }
        Spacer(Modifier.height(16.dp))
        val label = when {
            a.isDose && meds.isNotEmpty() && supps.isNotEmpty() -> "MEDICINES & SUPPLEMENTS"
            a.isDose && meds.isEmpty() -> "SUPPLEMENTS"
            a.kind == "family" -> "FAMILY"
            else -> when (a.kind) { "dose" -> "MEDICINE"; "dose_change" -> "DOSE CHANGE"; "fast" -> "FASTING"; "leave" -> "PLANNED TEST"; "class" -> "CLASS"; "wake" -> "WAKE UP"; else -> "DAYBEAT" }
        }
        Text(t(label), color = accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
        val title = if (meds.isNotEmpty() && supps.isNotEmpty()) AlarmText.mixTitle(lang, meds.size, supps.size) else a.title
        Text(title, color = Paper, fontSize = 28.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, lineHeight = 32.sp)
        if (a.isDose && a.items.size > 1) {
            Spacer(Modifier.height(4.dp))
            Text(t("Tap one to leave it out"), color = Muted, fontSize = 13.sp)
            Spacer(Modifier.height(8.dp))
            // Many doses at once scroll, so the buttons always stay on screen.
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState())) {
                listOf(meds to "Medicines", supps to "Supplements").filter { it.first.isNotEmpty() }.forEach { (list, heading) ->
                    if (meds.isNotEmpty() && supps.isNotEmpty()) Text(t(heading), color = Muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp, start = 4.dp))
                    list.forEach { i ->
                        val on = i.key in ticked
                        Row(
                            Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(14.dp)).background(Chip)
                                .clickable { ticked = if (on) ticked - i.key else ticked + i.key }.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            // The tick: filled when it goes in with Taken.
                            Box(Modifier.size(26.dp).clip(CircleShape).then(if (on) Modifier.background(if (i.supp) Honey else Mint) else Modifier.border(2.dp, Muted, CircleShape)), contentAlignment = Alignment.Center) {
                                if (on) Text("✓", color = Ink, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                            }
                            Spacer(Modifier.width(10.dp))
                            PillDrawing(i.shape, i.color, 34.dp)
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(i.label, color = if (on) Paper else Muted, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                                i.note?.let { Text(it, color = Muted, fontSize = 13.sp) }
                                StockLine(i, lang)
                            }
                            Text(i.dose, color = if (on) Paper else Muted, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        } else {
            val one = a.items.firstOrNull()
            Spacer(Modifier.height(6.dp))
            // One dose: how much to take is the biggest thing after the name.
            if (one != null && one.dose.isNotBlank()) Text(one.dose, color = accent, fontSize = 26.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            else Text(a.body, color = Paper, fontSize = 19.sp, textAlign = TextAlign.Center)
            one?.note?.let { Text(it, color = Muted, fontSize = 15.sp, textAlign = TextAlign.Center) }
            one?.let { StockLine(it, lang) }
        }
        Spacer(Modifier.weight(1f))
        val big = Modifier.fillMaxWidth().height(64.dp)
        val small = ButtonDefaults.buttonColors(containerColor = Chip, contentColor = Paper)
        if (snoozing) {
            // How long: the usual snooze is first.
            Text(t("Ring again in"), color = Muted, fontSize = 14.sp)
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(5, 10, 15, 30).forEach { m ->
                    Button({ onAnswer("SNOOZE:$m", null) }, Modifier.weight(1f).height(56.dp), colors = small) { Text(t("{n} min", "n" to m), fontSize = 15.sp) }
                }
            }
            Spacer(Modifier.height(12.dp))
            Button({ snoozing = false }, Modifier.fillMaxWidth().height(52.dp), colors = small) { Text(t("Cancel"), fontSize = 16.sp) }
        } else if (a.isDose) {
            val all = ticked.size == a.items.size
            Button(
                { scope.launch { onAnswer("TAKEN", if (all) null else ticked) } }, big, enabled = ticked.isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Ink),
            ) { Text(if (all) t("Taken") else t("Taken · {n} of {total}", "n" to ticked.size, "total" to a.items.size), fontSize = 19.sp, fontWeight = FontWeight.SemiBold) }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button({ snoozing = true }, Modifier.weight(1f).height(56.dp), colors = small) { Text(t("Snooze"), fontSize = 17.sp) }
                if (meds.isNotEmpty()) Button({ onAnswer("SKIP", null) }, Modifier.weight(1f).height(56.dp), colors = small) { Text(t("Skip today"), fontSize = 17.sp) }
            }
        } else {
            Button({ onAnswer("DISMISS", null) }, big, colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Ink)) { Text(t("OK"), fontSize = 19.sp, fontWeight = FontWeight.SemiBold) }
            Spacer(Modifier.height(12.dp))
            Button({ snoozing = true }, Modifier.fillMaxWidth().height(56.dp), colors = small) { Text(t("Snooze"), fontSize = 17.sp) }
        }
        Spacer(Modifier.height(10.dp))
        Text(t("Rings even on silent. A volume key quietens it."), color = Muted, fontSize = 13.sp, textAlign = TextAlign.Center)
    }
}

/** "Only 4 left · reorder soon" when stock is low. */
@Composable
private fun StockLine(i: AlarmItem, lang: String) {
    if (i.low && i.stock != null) Text(if (i.stock <= 0) AlarmText.t(lang, "None left in stock · reorder") else AlarmText.t(lang, "Only {n} left · reorder soon", "n" to i.stock), color = Amber, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
}
