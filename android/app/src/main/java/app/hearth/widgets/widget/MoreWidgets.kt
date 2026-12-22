package app.hearth.widgets.widget

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalSize
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import app.hearth.widgets.model.Next
import app.hearth.widgets.model.Summary
import app.hearth.widgets.model.hoursMinutes
import app.hearth.widgets.model.inDays
import app.hearth.widgets.model.lateText
import app.hearth.widgets.model.mealLabel
import app.hearth.widgets.model.time12

@Composable
internal fun Title(text: String, sub: String? = null) {
    Text(text, style = TextStyle(color = Pal.fg, fontSize = 15.sp, fontWeight = FontWeight.Bold), maxLines = 1)
    if (sub != null) Text(sub, style = TextStyle(color = Pal.muted, fontSize = 11.sp), maxLines = 1)
}

@Composable
internal fun Empty(text: String) {
    Box(modifier = GlanceModifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(text, style = TextStyle(color = Pal.muted, fontSize = 12.sp))
    }
}

@Composable
internal fun Line(left: String, right: String? = null, rightColor: androidx.glance.unit.ColorProvider = Pal.muted, modifier: GlanceModifier = GlanceModifier) {
    Row(modifier = modifier.fillMaxWidth().height(26.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(left, style = TextStyle(color = Pal.fg, fontSize = 13.sp), maxLines = 1, modifier = GlanceModifier.defaultWeight())
        if (right != null) Text(right, style = TextStyle(color = rightColor, fontSize = 12.sp), maxLines = 1)
    }
}

@Composable
internal fun Bar(ctx: Context, p: Double, color: Int, widthDp: Int) {
    val d = ctx.resources.displayMetrics.density
    val w = (widthDp * d).toInt().coerceAtLeast(20)
    val h = (8 * d).toInt()
    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val c = Canvas(bmp)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    paint.color = RingColor.TRACK
    c.drawRoundRect(0f, 0f, w.toFloat(), h.toFloat(), h / 2f, h / 2f, paint)
    paint.color = color
    val fill = (w * p.coerceIn(0.0, 1.0)).toFloat()
    if (fill > 0f) c.drawRoundRect(0f, 0f, fill.coerceAtLeast(h.toFloat()), h.toFloat(), h / 2f, h / 2f, paint)
    Image(ImageProvider(bmp), "${(p * 100).toInt()} percent", GlanceModifier.fillMaxWidth().height(8.dp))
}

// ------------------------------------------------------------------ Day arc --
class DayArcWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val w = LocalSize.current.width.value.toInt().coerceAtLeast(120) - 28
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx))) {
            Title("Today so far", "${s.arc.size} logged")
            Spacer(GlanceModifier.height(10.dp))
            val d = ctx.resources.displayMetrics.density
            val px = (w * d).toInt()
            val h = (36 * d).toInt()
            val bmp = Bitmap.createBitmap(px, h, Bitmap.Config.ARGB_8888)
            val c = Canvas(bmp)
            val paint = Paint(Paint.ANTI_ALIAS_FLAG)
            paint.color = RingColor.TRACK
            c.drawRoundRect(0f, h / 2f - 2 * d, px.toFloat(), h / 2f + 2 * d, 2 * d, 2 * d, paint)
            // 06:00 to 24:00 across the width; earlier events pin to the left.
            for (e in s.arc) {
                val m = (e.t.substringBefore(':').toIntOrNull() ?: 0) * 60 + (e.t.substringAfter(':').toIntOrNull() ?: 0)
                val x = ((m - 360) / 1080f).coerceIn(0f, 1f) * (px - 12 * d) + 6 * d
                paint.color = RingColor.of(e.k)
                c.drawCircle(x, h / 2f, 5.5f * d, paint)
            }
            Image(ImageProvider(bmp), "Timeline of what you logged today", GlanceModifier.fillMaxWidth().height(36.dp))
            Row(modifier = GlanceModifier.fillMaxWidth()) {
                for (t in listOf("6am", "12pm", "6pm", "12am")) Text(t, style = TextStyle(color = Pal.muted, fontSize = 10.sp), modifier = GlanceModifier.defaultWeight())
            }
            Spacer(GlanceModifier.height(8.dp))
            Row {
                for ((k, name) in listOf("water" to "Water", "food" to "Meals", "meds" to "Doses", "check" to "Check-in")) {
                    Box(modifier = GlanceModifier.width(8.dp).height(8.dp).background(Pal.of(RingColor.of(k).toLong() and 0xFFFFFFFFL)).cornerRadius(4.dp)) {}
                    Spacer(GlanceModifier.width(4.dp))
                    Text(name, style = TextStyle(color = Pal.muted, fontSize = 10.sp))
                    Spacer(GlanceModifier.width(10.dp))
                }
            }
        }
    }
}
class DayArcWidgetReceiver : HearthReceiver() { override val glanceAppWidget = DayArcWidget() }

// ------------------------------------------------------------------ Next up --
class NextUpWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp)) {
            Title("Next up", if (s.next.isEmpty()) "Nothing due" else "${s.next.size} to do")
            Spacer(GlanceModifier.height(6.dp))
            if (s.next.isEmpty()) Empty(if (s.closed) "Day closed" else "All caught up")
            s.next.take(3).forEach { n ->
                Row(modifier = GlanceModifier.fillMaxWidth().height(40.dp), verticalAlignment = Alignment.CenterVertically) {
                    val (label, sub) = when (n) {
                        is Next.Dose -> listOfNotNull(n.label, n.strength).joinToString(" ") to (time12(n.time) + if (n.overdue) " · ${lateText(s.now, n.time)}" else "")
                        is Next.Water -> "Water is behind" to "catch up"
                        is Next.Meal -> "${mealLabel(n.meal)} not logged" to "tap to log"
                        Next.Check -> "Evening check-in" to "sleep, mood, energy"
                        is Next.Task -> n.title to (n.start?.let { time12(it) } ?: "today's plan")
                    }
                    Column(modifier = GlanceModifier.defaultWeight()) {
                        Text(label, style = TextStyle(color = Pal.fg, fontSize = 13.sp, fontWeight = FontWeight.Medium), maxLines = 1)
                        Text(sub, style = TextStyle(color = if (n is Next.Dose && n.overdue) Pal.danger else Pal.muted, fontSize = 11.sp), maxLines = 1)
                    }
                    when (n) {
                        is Next.Dose -> Pill("Take", Pal.accent, Pal.onAccent, actionRunCallback<TakeDoseAction>(actionParametersOf(MED to n.medicineId, TIME to n.time)), GlanceModifier.width(64.dp), 34.dp)
                        is Next.Water -> Pill("+250", Pal.waterSoft, Pal.water, actionRunCallback<LogWaterAction>(actionParametersOf(ML to 250)), GlanceModifier.width(64.dp), 34.dp)
                        is Next.Meal -> Pill("Log", Pal.foodSoft, Pal.food, openHearth(ctx, "/log"), GlanceModifier.width(64.dp), 34.dp)
                        Next.Check -> Pill("Open", Pal.accentSoft, Pal.accent, openHearth(ctx, "/checkin"), GlanceModifier.width(64.dp), 34.dp)
                        is Next.Task -> Pill("Done", Pal.accentSoft, Pal.accent, actionRunCallback<ToggleTaskAction>(actionParametersOf(TASK_ID to n.id, TASK_DONE to true)), GlanceModifier.width(64.dp), 34.dp)
                    }
                }
            }
        }
    }
}
class NextUpWidgetReceiver : HearthReceiver() { override val glanceAppWidget = NextUpWidget() }

// ----------------------------------------------------------------- Calories --
class CaloriesWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val f = s.food
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx, "/food"))) {
            if (f == null) { Empty("Food tracking is off"); return@Column }
            Title("Food", if (f.goal != null) "${f.goal} kcal goal" else "Today")
            Spacer(GlanceModifier.height(6.dp))
            Text("${f.kcal} kcal", style = TextStyle(color = Pal.fg, fontSize = 22.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            if (f.goal != null && f.goal > 0) {
                Spacer(GlanceModifier.height(4.dp))
                Bar(ctx, f.kcal.toDouble() / f.goal, RingColor.FOOD, (LocalSize.current.width.value - 28).toInt())
                Text(if (f.kcal <= f.goal) "${f.goal - f.kcal} left" else "${f.kcal - f.goal} over", style = TextStyle(color = Pal.muted, fontSize = 11.sp), maxLines = 1)
            }
            Spacer(GlanceModifier.height(6.dp))
            Text(
                "P ${f.protein}${f.proteinGoal?.let { "/$it" } ?: ""} g · C ${f.carbs} g · F ${f.fat} g",
                style = TextStyle(color = Pal.muted, fontSize = 12.sp), maxLines = 1,
            )
        }
    }
}
class CaloriesWidgetReceiver : HearthReceiver() { override val glanceAppWidget = CaloriesWidget() }

// --------------------------------------------------------------------- Body --
class BodyWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val w = s.weight
        val st = s.steps
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx, "/body"))) {
            if (w == null && st == null) { Empty("Body tracking is off"); return@Column }
            Title("Body")
            Spacer(GlanceModifier.height(6.dp))
            if (w != null) {
                Text(w.kg?.let { "${"%.1f".format(it)} kg" } ?: "No weight yet", style = TextStyle(color = Pal.fg, fontSize = 22.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                if (w.kg != null && w.target != null) {
                    val diff = w.kg - w.target
                    Text(if (kotlin.math.abs(diff) < 0.05) "At target" else "${"%.1f".format(kotlin.math.abs(diff))} kg ${if (diff > 0) "to lose" else "to gain"}", style = TextStyle(color = Pal.muted, fontSize = 11.sp), maxLines = 1)
                }
            }
            if (st != null) {
                Spacer(GlanceModifier.height(6.dp))
                Line("Steps", st.steps?.let { "%,d".format(it) } ?: "–")
                Line("Sleep", st.sleepMin?.let { hoursMinutes(it) } ?: "–")
                if (st.restingHr != null) Line("Resting HR", "${st.restingHr} bpm")
            }
        }
    }
}
class BodyWidgetReceiver : HearthReceiver() { override val glanceAppWidget = BodyWidget() }

// ------------------------------------------------------------------ Cooking --
class CookingWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val c = s.cooking
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx, "/meals"))) {
            if (c == null) { Empty("Meal planning is off"); return@Column }
            Title("Cooking today")
            Spacer(GlanceModifier.height(4.dp))
            if (c.plan.isEmpty()) Line("Nothing planned", null, Pal.muted)
            c.plan.take(3).forEach { Line(it.title, mealLabel(it.meal)) }
            if (c.expiring.isNotEmpty()) {
                Spacer(GlanceModifier.height(6.dp))
                Text("Use soon", style = TextStyle(color = Pal.muted, fontSize = 11.sp, fontWeight = FontWeight.Medium))
                c.expiring.take(2).forEach { Line(it.name, inDays(it.days), if (it.days <= 1) Pal.danger else Pal.muted) }
            }
        }
    }
}
class CookingWidgetReceiver : HearthReceiver() { override val glanceAppWidget = CookingWidget() }

// ------------------------------------------------------------------ Fitness --
class FitnessWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val classes = s.fitness
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp)) {
            if (classes == null) { Empty("Fitness is off"); return@Column }
            Title("Workouts", if (classes.isEmpty()) "Rest day" else "${classes.count { it.status == "done" }} of ${classes.size} done")
            Spacer(GlanceModifier.height(6.dp))
            if (classes.isEmpty()) Empty("Nothing scheduled today")
            classes.take(2).forEach { k ->
                Row(modifier = GlanceModifier.fillMaxWidth().height(44.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight().clickable(openHearth(ctx, "/fitness"))) {
                        Text(k.name, style = TextStyle(color = Pal.fg, fontSize = 13.sp, fontWeight = FontWeight.Medium), maxLines = 1)
                        Text(time12(k.time), style = TextStyle(color = Pal.muted, fontSize = 11.sp), maxLines = 1)
                    }
                    val done = k.status == "done"
                    val skipped = k.status == "skipped"
                    Pill(if (done) "Done ✓" else "Done", if (done) Pal.accent else Pal.accentSoft, if (done) Pal.onAccent else Pal.accent,
                        actionRunCallback<MarkClassAction>(actionParametersOf(CLASS_ID to k.id, CLASS_STATUS to "done")), GlanceModifier.width(70.dp), 34.dp)
                    Spacer(GlanceModifier.width(6.dp))
                    Pill("Skip", if (skipped) Pal.fg else Pal.surface2, if (skipped) Pal.surface else Pal.muted,
                        actionRunCallback<MarkClassAction>(actionParametersOf(CLASS_ID to k.id, CLASS_STATUS to "skipped")), GlanceModifier.width(56.dp), 34.dp)
                }
            }
        }
    }
}
class FitnessWidgetReceiver : HearthReceiver() { override val glanceAppWidget = FitnessWidget() }

// ---------------------------------------------------------------- Coming up --
class ComingUpWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val items = s.upcoming
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx))) {
            if (items == null) { Empty("Nothing to show"); return@Column }
            Title("Coming up")
            Spacer(GlanceModifier.height(4.dp))
            if (items.isEmpty()) Empty("Nothing due soon")
            items.take(5).forEach { Line(it.label, inDays(it.days), if (it.days < 0) Pal.danger else Pal.muted) }
        }
    }
}
class ComingUpWidgetReceiver : HearthReceiver() { override val glanceAppWidget = ComingUpWidget() }

// ----------------------------------------------------------------- Meetings --
class MeetingsWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val c = s.calendar
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx))) {
            if (c == null) { Empty("Connect your work calendar in Daybeat → Settings"); return@Column }
            val sub = when {
                c.count == 0 -> "No meetings today"
                c.busyMin == 0 -> "${c.count} all-day"
                else -> hoursMinutes(c.busyMin) + " in meetings" + (c.minutesToNext?.takeIf { it in 0..60 }?.let { " · next in $it min" } ?: "")
            }
            Title("Meetings", sub + if (c.error) " · may be out of date" else "")
            Spacer(GlanceModifier.height(4.dp))
            val tall = LocalSize.current.height >= 160.dp
            c.events.take(if (tall) 4 else 2).forEach { m ->
                Line(m.title + if (m.online) " · online" else "", if (m.allDay) "all day" else time12(m.start))
            }
            val tip = c.tips.firstOrNull()
            if (tip != null && tall) {
                Spacer(GlanceModifier.height(6.dp))
                Text(tip, style = TextStyle(color = Pal.accent, fontSize = 11.sp), maxLines = 3)
            }
        }
    }
}
class MeetingsWidgetReceiver : HearthReceiver() { override val glanceAppWidget = MeetingsWidget() }
