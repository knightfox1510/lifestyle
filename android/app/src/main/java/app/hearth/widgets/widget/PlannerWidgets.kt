package app.hearth.widgets.widget

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceModifier
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.layout.Alignment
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
import app.hearth.widgets.model.Summary
import app.hearth.widgets.model.inDays
import app.hearth.widgets.model.time12
import java.text.NumberFormat
import java.util.Currency
import java.util.Locale

/** Planner widgets: goals, today's plan, chores, jars (view only) and reading. */

private fun money(n: Double, currency: String): String = runCatching {
    NumberFormat.getCurrencyInstance(Locale("en", "IN")).apply { this.currency = Currency.getInstance(currency); maximumFractionDigits = 0 }.format(n)
}.getOrElse { "${n.toLong()} $currency" }

// -------------------------------------------------------------------- Goals --
class GoalsWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val g = s.goals
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp)) {
            if (g == null) { Empty("Goals are off"); return@Column }
            Title("Next steps", "${g.pct}% of your climb · ${g.active} active")
            Spacer(GlanceModifier.height(6.dp))
            Bar(ctx, g.pct / 100.0, RingColor.of("meds"), 220)
            Spacer(GlanceModifier.height(4.dp))
            if (g.next.isEmpty()) Empty(if (g.active == 0) "Add a goal in Daybeat" else "No open steps")
            g.next.take(2).forEach { n ->
                Row(modifier = GlanceModifier.fillMaxWidth().height(42.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight().clickable(openHearth(ctx, "/plan"))) {
                        Text(n.title, style = TextStyle(color = Pal.fg, fontSize = 13.sp, fontWeight = FontWeight.Medium), maxLines = 1)
                        Text(n.goal + (n.days?.let { " · " + inDays(it) } ?: ""), style = TextStyle(color = if ((n.days ?: 1) < 0) Pal.danger else Pal.muted, fontSize = 11.sp), maxLines = 1)
                    }
                    Pill("Done", Pal.accentSoft, Pal.accent, actionRunCallback<TickStepAction>(actionParametersOf(STEP_ID to n.id)), GlanceModifier.width(62.dp), 34.dp)
                }
            }
        }
    }
}
class GoalsWidgetReceiver : HearthReceiver() { override val glanceAppWidget = GoalsWidget() }

// --------------------------------------------------------------------- Plan --
class PlanWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val p = s.plan
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp)) {
            if (p == null) { Empty("Planner is off"); return@Column }
            Title("Today's plan", if (p.total == 0) "Nothing planned" else "${p.done} of ${p.total} done" + if (p.focusMin > 0) " · ${p.focusMin} min focused" else "")
            Spacer(GlanceModifier.height(4.dp))
            if (p.total == 0) Empty("Plan your day in Daybeat")
            // Open tasks first so a long list never hides what is still to do.
            (p.tasks.filter { !it.done } + p.tasks.filter { it.done }).take(4).forEach { t ->
                Row(modifier = GlanceModifier.fillMaxWidth().height(36.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight().clickable(openHearth(ctx, "/plan/tasks"))) {
                        Text(t.title, style = TextStyle(color = if (t.done) Pal.muted else Pal.fg, fontSize = 13.sp, fontWeight = FontWeight.Medium), maxLines = 1)
                        Text(listOfNotNull(t.start?.let { time12(it) }, "${t.min} min").joinToString(" · "), style = TextStyle(color = Pal.muted, fontSize = 11.sp), maxLines = 1)
                    }
                    Pill(if (t.done) "✓" else "Done", if (t.done) Pal.accent else Pal.accentSoft, if (t.done) Pal.onAccent else Pal.accent,
                        actionRunCallback<ToggleTaskAction>(actionParametersOf(TASK_ID to t.id, TASK_DONE to !t.done)), GlanceModifier.width(58.dp), 30.dp)
                }
            }
        }
    }
}
class PlanWidgetReceiver : HearthReceiver() { override val glanceAppWidget = PlanWidget() }

// ------------------------------------------------------------------- Chores --
class ChoresWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val c = s.chores
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp)) {
            if (c == null) { Empty("Chores are off"); return@Column }
            Title("Chores", if (c.due.isEmpty()) "All done" else "${c.due.size} due · this week you ${c.weekYou} · them ${c.weekThem}")
            Spacer(GlanceModifier.height(4.dp))
            if (c.due.isEmpty()) Empty("Nothing due today")
            c.due.take(3).forEach { ch ->
                Row(modifier = GlanceModifier.fillMaxWidth().height(38.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = GlanceModifier.defaultWeight().clickable(openHearth(ctx, "/chores"))) {
                        Text((ch.emoji?.let { "$it " } ?: "") + ch.name, style = TextStyle(color = Pal.fg, fontSize = 13.sp, fontWeight = FontWeight.Medium), maxLines = 1)
                        val turn = when (ch.turn) { "you" -> "your turn"; "them" -> "their turn"; else -> "anyone" }
                        Text("$turn · ${ch.points} pts" + if (ch.days < 0) " · ${inDays(ch.days)}" else "", style = TextStyle(color = if (ch.days < 0) Pal.danger else Pal.muted, fontSize = 11.sp), maxLines = 1)
                    }
                    Pill("Done", Pal.accentSoft, Pal.accent, actionRunCallback<DoneChoreAction>(actionParametersOf(CHORE_ID to ch.id)), GlanceModifier.width(62.dp), 32.dp)
                }
            }
        }
    }
}
class ChoresWidgetReceiver : HearthReceiver() { override val glanceAppWidget = ChoresWidget() }

// --------------------------------------------------------------------- Jars --
/** View only: a tap opens Daybeat. Nothing here moves money. */
class JarsWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val jars = s.jars
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx, "/jars"))) {
            if (jars == null) { Empty("Jars are off"); return@Column }
            Title("Savings jars", if (jars.isEmpty()) "No jars yet" else "${jars.size} filling")
            Spacer(GlanceModifier.height(6.dp))
            if (jars.isEmpty()) Empty("Start a jar in Daybeat")
            jars.take(3).forEach { j ->
                Column(modifier = GlanceModifier.fillMaxWidth().padding(bottom = 6.dp)) {
                    Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text((j.emoji?.let { "$it " } ?: "") + j.name, style = TextStyle(color = Pal.fg, fontSize = 12.sp, fontWeight = FontWeight.Medium), maxLines = 1, modifier = GlanceModifier.defaultWeight())
                        Text("${j.pct}%", style = TextStyle(color = Pal.muted, fontSize = 12.sp), maxLines = 1)
                    }
                    Bar(ctx, j.pct / 100.0, RingColor.of("food"), 220)
                    Text("${money(j.saved, j.currency)} of ${money(j.target, j.currency)}", style = TextStyle(color = Pal.muted, fontSize = 10.sp), maxLines = 1)
                }
            }
        }
    }
}
class JarsWidgetReceiver : HearthReceiver() { override val glanceAppWidget = JarsWidget() }

// ------------------------------------------------------------------ Reading --
class ReadingWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val books = s.reading
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx, "/library"))) {
            if (books == null) { Empty("Library is off"); return@Column }
            Title("Reading now", if (books.isEmpty()) "Nothing in progress" else "${books.size} in progress")
            Spacer(GlanceModifier.height(6.dp))
            if (books.isEmpty()) Empty("Pick something from your list")
            books.take(3).forEach { b ->
                Column(modifier = GlanceModifier.fillMaxWidth().padding(bottom = 6.dp)) {
                    Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text(b.title, style = TextStyle(color = Pal.fg, fontSize = 12.sp, fontWeight = FontWeight.Medium), maxLines = 1, modifier = GlanceModifier.defaultWeight())
                        Text(b.pct?.let { "$it%" } ?: "p. ${b.page}", style = TextStyle(color = Pal.muted, fontSize = 12.sp), maxLines = 1)
                    }
                    if (b.pct != null) Bar(ctx, b.pct / 100.0, RingColor.of("meds"), 220)
                }
            }
        }
    }
}
class ReadingWidgetReceiver : HearthReceiver() { override val glanceAppWidget = ReadingWidget() }

// ------------------------------------------------------------------- Recomp --
/** Fat loss at a glance: readiness and the day's call, protein so far, the weekly weight trend and lifting days. */
class RecompWidget : HearthWidget() {
    @Composable
    override fun Body(ctx: Context, s: Summary) {
        val b = s.recomp
        Column(modifier = GlanceModifier.fillMaxSize().padding(14.dp).clickable(openHearth(ctx, "/body"))) {
            if (b == null) { Empty("Body tracking is off"); return@Column }
            val call = when (b.call) { "hard" -> "Train hard today"; "normal" -> "A normal day"; "easy" -> "Go easy today"; else -> "No readiness yet" }
            Title("Recomp", call)
            Spacer(GlanceModifier.height(6.dp))
            Row(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = GlanceModifier.defaultWeight()) {
                    Text(b.readiness?.toString() ?: "–", style = TextStyle(color = Pal.fg, fontSize = 26.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                    Text("readiness", style = TextStyle(color = Pal.muted, fontSize = 10.sp), maxLines = 1)
                }
                Column(modifier = GlanceModifier.defaultWeight()) {
                    Text(b.kgPerWeek?.let { (if (it > 0) "+" else "") + "%.1f".format(it) } ?: "–", style = TextStyle(color = Pal.fg, fontSize = 26.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                    Text("kg a week", style = TextStyle(color = Pal.muted, fontSize = 10.sp), maxLines = 1)
                }
                Column(modifier = GlanceModifier.defaultWeight()) {
                    Text(b.liftDays.toString(), style = TextStyle(color = Pal.fg, fontSize = 26.sp, fontWeight = FontWeight.Bold), maxLines = 1)
                    Text("lift days", style = TextStyle(color = Pal.muted, fontSize = 10.sp), maxLines = 1)
                }
            }
            Spacer(GlanceModifier.height(6.dp))
            Line("Protein", b.proteinGoal?.let { "${b.protein} / $it g" } ?: "${b.protein} g")
            if (b.proteinGoal != null && b.proteinGoal > 0) Bar(ctx, (b.protein.toDouble() / b.proteinGoal).coerceAtMost(1.0), RingColor.of("meds"), 220)
            b.climb?.let { c ->
                Spacer(GlanceModifier.height(4.dp))
                val kg = { v: Double -> if (v % 1.0 == 0.0) v.toInt().toString() else "%.1f".format(v) }
                Line("To ${kg(c.target)} kg", "${c.pct}%" + (c.nextCamp?.let { " · next ${kg(it)}" } ?: ""))
                Bar(ctx, c.pct / 100.0, RingColor.of("water"), 220)
            }
        }
    }
}
class RecompWidgetReceiver : HearthReceiver() { override val glanceAppWidget = RecompWidget() }
