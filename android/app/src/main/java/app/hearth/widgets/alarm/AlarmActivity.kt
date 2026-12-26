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
import androidx.compose.runtime.rememberCoroutineScope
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
        setContent { AlarmScreen(alarm) { verb -> answer(id, verb) } }
        // This screen plays the sound itself, so it can pause to say what the alarm is for.
        Ringer.quiet(this, alarm)
        val settings = AlarmStore.settings(this)
        sound = AlarmSound(this, if (settings.readAloud) alarm.speak.ifBlank { null } else null, AlarmStore.lang(this)).also { it.start() }
    }

    override fun onDestroy() {
        sound?.release()
        super.onDestroy()
    }

    private fun answer(id: String, verb: String) {
        kotlinx.coroutines.MainScope().launch {
            AlarmActions.answer(applicationContext, id, verb)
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
private fun AlarmScreen(a: Alarm, onAnswer: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val now = Date()
    Column(
        Modifier.fillMaxSize().background(Ink).padding(horizontal = 24.dp, vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(SimpleDateFormat("EEEE d MMMM", Locale.getDefault()).format(now), color = Muted, fontSize = 15.sp)
        Text(SimpleDateFormat("HH:mm", Locale.getDefault()).format(now), color = Paper, fontSize = 72.sp, fontWeight = FontWeight.Medium)
        Spacer(Modifier.height(28.dp))
        Box(Modifier.size(120.dp).clip(CircleShape).background(Mint), contentAlignment = Alignment.Center) {
            val first = a.items.firstOrNull()
            if (a.isDose && first != null) PillDrawing(first.shape, first.color, 84.dp)
            else Text(when (a.kind) { "fast" -> "🍽"; "leave", "class" -> "🚶"; "dose_change" -> "↕"; "wake" -> "☀"; else -> "⏰" }, fontSize = 48.sp)
        }
        Spacer(Modifier.height(20.dp))
        Text(when (a.kind) { "dose" -> "MEDICINE"; "dose_change" -> "DOSE CHANGE"; "fast" -> "FASTING"; "leave" -> "PLANNED TEST"; "class" -> "CLASS"; "wake" -> "WAKE UP"; else -> "DAYBEAT" }, color = Mint, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.sp)
        Text(a.title, color = Paper, fontSize = 30.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, lineHeight = 34.sp)
        if (a.isDose && a.items.size > 1) {
            Spacer(Modifier.height(12.dp))
            // Many doses at once scroll, so the buttons always stay on screen.
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState())) { a.items.forEach { i ->
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(14.dp)).background(Chip).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    PillDrawing(i.shape, i.color, 36.dp)
                    Spacer(Modifier.size(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text(i.label, color = Paper, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                        i.note?.let { Text(it, color = Muted, fontSize = 13.sp) }
                        StockLine(i)
                    }
                    Text(i.dose, color = Paper, fontSize = 17.sp)
                }
            } }
        } else {
            Spacer(Modifier.height(6.dp))
            Text(a.items.firstOrNull()?.dose ?: a.body, color = Paper, fontSize = 19.sp, textAlign = TextAlign.Center)
            a.items.firstOrNull()?.note?.let { Text(it, color = Muted, fontSize = 14.sp, textAlign = TextAlign.Center) }
            a.items.firstOrNull()?.let { StockLine(it) }
        }
        Spacer(Modifier.weight(1f))
        val big = Modifier.fillMaxWidth().height(64.dp)
        val small = ButtonDefaults.buttonColors(containerColor = Chip, contentColor = Paper)
        if (a.isDose) {
            Button({ scope.launch { onAnswer("TAKEN") } }, big, colors = ButtonDefaults.buttonColors(containerColor = Mint, contentColor = Ink)) { Text("Taken", fontSize = 19.sp, fontWeight = FontWeight.SemiBold) }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button({ onAnswer("SNOOZE") }, Modifier.weight(1f).height(56.dp), colors = small) { Text("Snooze", fontSize = 17.sp) }
                Button({ onAnswer("SKIP") }, Modifier.weight(1f).height(56.dp), colors = small) { Text("Skip today", fontSize = 17.sp) }
            }
        } else {
            Button({ onAnswer("DISMISS") }, big, colors = ButtonDefaults.buttonColors(containerColor = Mint, contentColor = Ink)) { Text("OK", fontSize = 19.sp, fontWeight = FontWeight.SemiBold) }
            Spacer(Modifier.height(12.dp))
            Button({ onAnswer("SNOOZE") }, Modifier.fillMaxWidth().height(56.dp), colors = small) { Text("Snooze", fontSize = 17.sp) }
        }
        Spacer(Modifier.height(10.dp))
        Text("Rings even on silent. A volume key quietens it.", color = Muted, fontSize = 13.sp, textAlign = TextAlign.Center)
    }
}

/** "Only 4 left · reorder soon" when stock is low. */
@Composable
private fun StockLine(i: AlarmItem) {
    if (i.low && i.stock != null) Text(if (i.stock <= 0) "None left in stock · reorder" else "Only ${i.stock} left · reorder soon", color = Color(0xFFF0B45A), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
}
