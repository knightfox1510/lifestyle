package app.hearth.widgets.sync

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import app.hearth.widgets.widget.BodyWidgetReceiver
import app.hearth.widgets.widget.ChoresWidgetReceiver
import app.hearth.widgets.widget.GoalsWidgetReceiver
import app.hearth.widgets.widget.JarsWidgetReceiver
import app.hearth.widgets.widget.PlanWidgetReceiver
import app.hearth.widgets.widget.ReadingWidgetReceiver
import app.hearth.widgets.widget.RecompWidgetReceiver
import app.hearth.widgets.widget.CaloriesWidgetReceiver
import app.hearth.widgets.widget.ComingUpWidgetReceiver
import app.hearth.widgets.widget.CookingWidgetReceiver
import app.hearth.widgets.widget.FitnessWidgetReceiver
import app.hearth.widgets.widget.MeetingsWidgetReceiver

/** Asks the server only for data the placed widgets actually draw, which keeps every refresh quick. */
object Sections {
    fun forInstalled(ctx: Context): String {
        val mgr = AppWidgetManager.getInstance(ctx)
        fun has(c: Class<*>) = mgr.getAppWidgetIds(ComponentName(ctx, c)).isNotEmpty()
        // "tasks": this app understands planned tasks in Next up (older apps never ask for them).
        val wanted = mutableListOf("rings", "next", "arc", "groceries", "tasks")
        if (has(CaloriesWidgetReceiver::class.java)) wanted += "food"
        if (has(BodyWidgetReceiver::class.java)) wanted += listOf("weight", "steps")
        if (has(CookingWidgetReceiver::class.java)) wanted += "cooking"
        if (has(FitnessWidgetReceiver::class.java)) wanted += "fitness"
        if (has(ComingUpWidgetReceiver::class.java)) wanted += "upcoming"
        if (has(GoalsWidgetReceiver::class.java)) wanted += "goals"
        if (has(PlanWidgetReceiver::class.java)) wanted += "plan"
        if (has(ChoresWidgetReceiver::class.java)) wanted += "chores"
        if (has(JarsWidgetReceiver::class.java)) wanted += "jars"
        if (has(ReadingWidgetReceiver::class.java)) wanted += "reading"
        if (has(RecompWidgetReceiver::class.java)) wanted += "body"
        if (has(MeetingsWidgetReceiver::class.java)) { wanted += "calendar"; if ("fitness" !in wanted) wanted += "fitness" }
        return wanted.joinToString(",")
    }
}
