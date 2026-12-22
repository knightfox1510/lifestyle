package app.hearth.widgets.widget

import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.LocalSize
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.SizeMode
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.appWidgetBackground
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxHeight
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import app.hearth.widgets.AddGroceryActivity
import app.hearth.widgets.R
import app.hearth.widgets.data.Store
import app.hearth.widgets.model.Next
import app.hearth.widgets.model.Summary
import app.hearth.widgets.model.dateText
import app.hearth.widgets.model.greeting
import app.hearth.widgets.model.lateText
import app.hearth.widgets.model.litres
import app.hearth.widgets.model.mealLabel
import app.hearth.widgets.model.mlText
import app.hearth.widgets.model.time12
import app.hearth.widgets.sync.Scheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

object HearthWidgets {
    suspend fun updateAll(ctx: Context) {
        TodayWidget().updateAll(ctx)
        WaterWidget().updateAll(ctx)
        GroceryWidget().updateAll(ctx)
        QuickLogWidget().updateAll(ctx)
        DayArcWidget().updateAll(ctx)
        NextUpWidget().updateAll(ctx)
        CaloriesWidget().updateAll(ctx)
        BodyWidget().updateAll(ctx)
        CookingWidget().updateAll(ctx)
        FitnessWidget().updateAll(ctx)
        ComingUpWidget().updateAll(ctx)
        MeetingsWidget().updateAll(ctx)
    }
}

/** Shared frame: reads the cached summary (fast, no network) and draws the paired, loading or repair state. */
abstract class HearthWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Exact

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val data = withContext(Dispatchers.IO) { Triple(Store.isPaired(context), Store.needsRepair(context), Store.summary(context)) }
        provideContent {
            val (paired, repair, summary) = data
            Box(
                modifier = GlanceModifier.fillMaxSize().appWidgetBackground().background(Pal.surface).cornerRadius(26.dp),
                contentAlignment = Alignment.Center,
            ) {
                if (!paired || repair || summary == null) StateMessage(LocalContext.current, repair, paired)
                else Body(LocalContext.current, summary)
            }
        }
    }

    @Composable
    abstract fun Body(ctx: Context, s: Summary)
}

// ----------------------------------------------------------------- Today 4x2 --
class TodayWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val tall = LocalSize.current.height >= 200.dp
        Row(
            modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx)),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = GlanceModifier.defaultWeight().fillMaxHeight(), verticalAlignment = Alignment.CenterVertically) {
                Text(greeting(s.now), style = TextStyle(color = Pal.fg, fontSize = 16.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                Text(
                    dateText(s.date) + (s.streak?.takeIf { it > 0 }?.let { " · $it-day streak" } ?: ""),
                    style = TextStyle(color = Pal.muted, fontSize = 11.sp), maxLines = 1,
                )
                Spacer(GlanceModifier.height(8.dp))
                Row(modifier = GlanceModifier.fillMaxWidth()) {
                    for (r in s.rings.take(4)) {
                        Column(modifier = GlanceModifier.defaultWeight(), horizontalAlignment = Alignment.CenterHorizontally) {
                            Ring(ctx, r.p, RingColor.of(r.k), 34.dp, 4.5f, "${r.k} ${(r.p * 100).toInt()} percent")
                            Text(ringValue(r.k, r.v, r.t, s.now), style = TextStyle(color = Pal.fg, fontSize = 11.sp, fontWeight = FontWeight.Medium), maxLines = 1)
                            Text(ringLabel(r.k), style = TextStyle(color = Pal.muted, fontSize = 10.sp), maxLines = 1)
                        }
                    }
                }
            }
            Spacer(GlanceModifier.width(12.dp))
            Column(modifier = GlanceModifier.defaultWeight().fillMaxHeight(), verticalAlignment = Alignment.CenterVertically) {
                val items = s.next.take(if (tall) 3 else 1)
                if (items.isEmpty()) {
                    Text(if (s.closed) "Day closed" else "All caught up", style = TextStyle(color = Pal.accent, fontSize = 15.sp, fontWeight = FontWeight.Bold))
                    Text(if (s.closed) "Every goal done" else "Nothing due right now", style = TextStyle(color = Pal.muted, fontSize = 12.sp))
                }
                items.forEachIndexed { i, n ->
                    if (i > 0) Spacer(GlanceModifier.height(8.dp))
                    NextBlock(ctx, s, n)
                }
            }
        }
    }
}

@Composable
private fun NextBlock(ctx: Context, s: Summary, n: Next) {
    when (n) {
        is Next.Dose -> {
            Text(listOfNotNull(n.label, n.strength).joinToString(" "), style = TextStyle(color = Pal.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            val late = if (n.overdue) lateText(s.now, n.time) else ""
            Text(time12(n.time) + if (late.isNotEmpty()) " · $late" else "", style = TextStyle(color = if (n.overdue) Pal.danger else Pal.muted, fontSize = 12.sp), maxLines = 1)
            Spacer(GlanceModifier.height(4.dp))
            Pill("Take", Pal.accent, Pal.onAccent, actionRunCallback<TakeDoseAction>(actionParametersOf(MED to n.medicineId, TIME to n.time)), GlanceModifier.fillMaxWidth())
        }
        is Next.Water -> {
            Text("Water is behind", style = TextStyle(color = Pal.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            Text("${mlText(n.behind)} ml to catch up", style = TextStyle(color = Pal.muted, fontSize = 12.sp), maxLines = 1)
            Spacer(GlanceModifier.height(4.dp))
            Pill("+250 ml", Pal.waterSoft, Pal.water, actionRunCallback<LogWaterAction>(actionParametersOf(ML to 250)), GlanceModifier.fillMaxWidth())
        }
        is Next.Meal -> {
            Text("${mealLabel(n.meal)} not logged", style = TextStyle(color = Pal.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            Text("Say it or snap it", style = TextStyle(color = Pal.muted, fontSize = 12.sp), maxLines = 1)
            Spacer(GlanceModifier.height(4.dp))
            Pill("Log", Pal.foodSoft, Pal.food, openHearth(ctx, "/log"), GlanceModifier.fillMaxWidth())
        }
        is Next.Task -> {
            Text(n.title, style = TextStyle(color = Pal.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            Text(n.start?.let { time12(it) } ?: "Today's plan", style = TextStyle(color = if (n.overdue) Pal.danger else Pal.muted, fontSize = 12.sp), maxLines = 1)
            Spacer(GlanceModifier.height(4.dp))
            Pill("Done", Pal.accentSoft, Pal.accent, actionRunCallback<ToggleTaskAction>(actionParametersOf(TASK_ID to n.id, TASK_DONE to true)), GlanceModifier.fillMaxWidth())
        }
        Next.Check -> {
            Text("Evening check-in", style = TextStyle(color = Pal.fg, fontSize = 14.sp, fontWeight = FontWeight.Bold), maxLines = 1)
            Text("Sleep, mood, energy", style = TextStyle(color = Pal.muted, fontSize = 12.sp), maxLines = 1)
            Spacer(GlanceModifier.height(4.dp))
            Pill("Open", Pal.accentSoft, Pal.accent, openHearth(ctx, "/checkin"), GlanceModifier.fillMaxWidth())
        }
    }
}

private fun ringValue(k: String, v: Int, t: Int, now: String) = when (k) {
    "water" -> litres(v)
    "check" -> if (v >= t) "Done" else if (now < "18:00") "Later" else "Tonight"
    else -> "$v/$t"
}

private fun ringLabel(k: String) = when (k) { "water" -> "Water"; "food" -> "Meals"; "meds" -> "Doses"; else -> "Check-in" }

class TodayWidgetReceiver : HearthReceiver() {
    override val glanceAppWidget = TodayWidget()
}

// ----------------------------------------------------------------- Water 2x2 --
class WaterWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val pct = (s.waterMl * 100 / s.waterTarget.coerceAtLeast(1)).coerceAtMost(999)
        val roomy = LocalSize.current.height >= 140.dp
        Column(
            modifier = GlanceModifier.fillMaxSize().padding(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(contentAlignment = Alignment.Center, modifier = GlanceModifier.clickable(openHearth(ctx, "/"))) {
                Ring(ctx, s.waterMl.toDouble() / s.waterTarget.coerceAtLeast(1), RingColor.WATER, if (roomy) 70.dp else 56.dp, 7f, "Water $pct percent")
                Text("$pct%", style = TextStyle(color = Pal.fg, fontSize = if (roomy) 17.sp else 14.sp, fontWeight = FontWeight.Bold))
            }
            Text("${mlText(s.waterMl)} of ${mlText(s.waterTarget)} ml", style = TextStyle(color = Pal.muted, fontSize = 11.sp), maxLines = 1)
            Spacer(GlanceModifier.height(6.dp))
            Row(modifier = GlanceModifier.fillMaxWidth()) {
                Pill("+250", Pal.waterSoft, Pal.water, actionRunCallback<LogWaterAction>(actionParametersOf(ML to 250)), GlanceModifier.defaultWeight(), 40.dp)
                Spacer(GlanceModifier.width(6.dp))
                Pill("+500", Pal.water, Pal.onWater, actionRunCallback<LogWaterAction>(actionParametersOf(ML to 500)), GlanceModifier.defaultWeight(), 40.dp)
            }
        }
    }
}

class WaterWidgetReceiver : HearthReceiver() {
    override val glanceAppWidget = WaterWidget()
}

// -------------------------------------------------------------- Groceries 2x3 --
class GroceryWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val items = s.groceries.orEmpty()
        Column(modifier = GlanceModifier.fillMaxSize().padding(start = 14.dp, top = 10.dp, end = 10.dp, bottom = 10.dp)) {
            Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = GlanceModifier.defaultWeight().clickable(openHearth(ctx, "/groceries"))) {
                    Text("Groceries", style = TextStyle(color = Pal.fg, fontSize = 15.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                    Text(if (items.isEmpty()) "All done" else "${s.groceryOpen ?: items.size} to buy", style = TextStyle(color = Pal.muted, fontSize = 11.sp), maxLines = 1)
                }
                IconButton(R.drawable.ic_add, "Add an item", Pal.accent, Pal.onAccent, actionStartActivity(Intent(ctx, AddGroceryActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)), size = 40.dp)
            }
            Spacer(GlanceModifier.height(4.dp))
            if (items.isEmpty()) {
                Box(modifier = GlanceModifier.fillMaxSize().clickable(openHearth(ctx, "/groceries")), contentAlignment = Alignment.Center) {
                    Text("Nothing left to buy", style = TextStyle(color = Pal.muted, fontSize = 12.sp))
                }
            } else {
                LazyColumn(modifier = GlanceModifier.fillMaxSize()) {
                    items(items, itemId = { it.id.hashCode().toLong() }) { g ->
                        Row(
                            modifier = GlanceModifier.fillMaxWidth().height(40.dp).clickable(actionRunCallback<TickGroceryAction>(actionParametersOf(ITEM to g.id))),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(modifier = GlanceModifier.size(20.dp).background(Pal.track).cornerRadius(6.dp), contentAlignment = Alignment.Center) {
                                Box(modifier = GlanceModifier.size(16.dp).background(Pal.surface).cornerRadius(4.dp)) {}
                            }
                            Spacer(GlanceModifier.width(10.dp))
                            Text(g.name + (g.qty?.let { " · $it" } ?: ""), style = TextStyle(color = Pal.fg, fontSize = 14.sp), maxLines = 1)
                        }
                    }
                }
            }
        }
    }
}

class GroceryWidgetReceiver : HearthReceiver() {
    override val glanceAppWidget = GroceryWidget()
}

// ------------------------------------------------------------- Quick log 4x1 --
class QuickLogWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        Row(
            modifier = GlanceModifier.fillMaxSize().padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val slot = GlanceModifier.defaultWeight()
            Box(slot, contentAlignment = Alignment.Center) {
                IconButton(R.drawable.ic_water, "Log 250 ml of water", Pal.waterSoft, Pal.water, actionRunCallback<LogWaterAction>(actionParametersOf(ML to 250)))
            }
            Box(slot, contentAlignment = Alignment.Center) {
                IconButton(R.drawable.ic_meal, "Log a meal", Pal.foodSoft, Pal.food, openHearth(ctx, "/food"))
            }
            Box(slot, contentAlignment = Alignment.Center) {
                val hasDose = s.next.any { it is Next.Dose }
                IconButton(
                    R.drawable.ic_pill, if (hasDose) "Take the next dose" else "Open medicines", Pal.accentSoft, Pal.accent,
                    if (hasDose) actionRunCallback<TakeNextDoseAction>() else openHearth(ctx, "/medicines"),
                )
            }
            Box(slot, contentAlignment = Alignment.Center) {
                IconButton(R.drawable.ic_scale, "Log weight", Pal.surface2, Pal.fg, openHearth(ctx, "/body"))
            }
            Box(slot, contentAlignment = Alignment.Center) {
                IconButton(R.drawable.ic_mic, "Say it", Pal.accent, Pal.onAccent, openHearth(ctx, "/log"))
            }
        }
    }
}

class QuickLogWidgetReceiver : HearthReceiver() {
    override val glanceAppWidget = QuickLogWidget()
}

/** Pulls fresh data when a widget is added and keeps the 15-minute safety net running. */
abstract class HearthReceiver : GlanceAppWidgetReceiver() {
    override fun onUpdate(context: Context, appWidgetManager: android.appwidget.AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        if (Store.isPaired(context)) {
            Scheduler.ensurePeriodic(context)
            Scheduler.refreshNow(context)
        }
    }
}
