package app.hearth.widgets.model

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

/** The server's /api/widget/summary (v1), see docs/WIDGETS.md. */
data class Ring(val k: String, val v: Int, val t: Int, val p: Double)

sealed interface Next {
    data class Dose(val medicineId: String, val time: String, val overdue: Boolean, val label: String, val strength: String?) : Next
    data class Water(val ml: Int, val target: Int, val behind: Int) : Next
    data class Meal(val meal: String) : Next
    data object Check : Next
    data class Task(val id: String, val title: String, val start: String?, val overdue: Boolean) : Next
}

data class Dot(val t: String, val k: String)
data class Food(val kcal: Int, val goal: Int?, val protein: Int, val proteinGoal: Int?, val carbs: Int, val fat: Int)
data class Weight(val kg: Double?, val target: Double?, val change7: Double? = null, val session: String? = null)
data class Steps(
    val day: String, val steps: Int?, val sleepMin: Int?, val restingHr: Int?,
    val deepMin: Int? = null, val target: Int? = null, val readiness: Int? = null, val reason: String? = null,
)
data class PlanMeal(val meal: String, val title: String)
data class Expiring(val name: String, val days: Int)
data class Cooking(val plan: List<PlanMeal>, val expiring: List<Expiring>)
data class ClassItem(val id: String, val name: String, val time: String, val status: String?)
data class Meeting(val title: String, val start: String, val end: String, val allDay: Boolean, val online: Boolean, val tentative: Boolean)
data class Slot(val start: String, val end: String)
data class Calendar(
    val error: Boolean, val count: Int, val busyMin: Int, val level: String, val inProgress: Boolean,
    val minutesToNext: Int?, val events: List<Meeting>, val free: List<Slot>, val tips: List<String>,
)
data class Upcoming(val kind: String, val label: String, val days: Int)
data class GoalStep(val id: String, val title: String, val goal: String, val area: String, val days: Int?)
data class Goals(val pct: Int, val active: Int, val done: Int, val next: List<GoalStep>)
data class PlanTask(val id: String, val title: String, val start: String?, val min: Int, val done: Boolean, val goal: String?)
data class Plan(val tasks: List<PlanTask>, val done: Int, val total: Int, val focusMin: Int)
data class ChoreItem(val id: String, val name: String, val emoji: String?, val points: Int, val days: Int, val turn: String)
data class Chores(val due: List<ChoreItem>, val weekYou: Int, val weekThem: Int)
data class JarItem(val id: String, val name: String, val emoji: String?, val pct: Int, val saved: Double, val target: Double, val currency: String, val shared: Boolean)
data class Book(val id: String, val title: String, val kind: String, val pct: Int?, val page: Int, val total: Int?)
data class Recomp(val readiness: Int?, val call: String?, val protein: Int, val proteinGoal: Int?, val kgPerWeek: Double?, val liftDays: Int, val climb: Climb? = null)
/** The weight goal as a climb: how far up (0–100), the summit, and the next camp. */
data class Climb(val pct: Int, val target: Double, val nextCamp: Double?)
data class Grocery(val id: String, val name: String, val qty: String?)

data class Summary(
    val date: String,
    val now: String,
    val name: String,
    val privacy: String,
    val score: Int,
    val closed: Boolean,
    val left: Int,
    val streak: Int?,
    val rings: List<Ring>,
    val waterMl: Int,
    val waterTarget: Int,
    val waterBehind: Int,
    val next: List<Next>,
    val arc: List<Dot>,
    val groceries: List<Grocery>?,
    val groceryOpen: Int?,
    val generatedAt: Long,
    val refreshAt: Long,
    // Optional blocks: only present when asked for (see Sections) and the module is on.
    val food: Food? = null,
    val weight: Weight? = null,
    val steps: Steps? = null,
    val cooking: Cooking? = null,
    val fitness: List<ClassItem>? = null,
    val upcoming: List<Upcoming>? = null,
    val calendar: Calendar? = null,
    val goals: Goals? = null,
    val plan: Plan? = null,
    val chores: Chores? = null,
    val jars: List<JarItem>? = null,
    val reading: List<Book>? = null,
    val recomp: Recomp? = null,
) {
    fun ring(k: String) = rings.firstOrNull { it.k == k }
}

private fun JSONObject.str(k: String): String? = if (isNull(k) || !has(k)) null else getString(k)
private fun JSONObject.intOrNull(k: String): Int? = if (isNull(k) || !has(k)) null else getInt(k)
private fun JSONObject.dblOrNull(k: String): Double? = if (isNull(k) || !has(k)) null else getDouble(k)
private fun JSONObject.strOrNull(k: String): String? = if (isNull(k) || !has(k)) null else getString(k).takeIf { it.isNotBlank() }
private fun JSONObject.intOr(k: String, d: Int) = if (isNull(k) || !has(k)) d else getInt(k)

private inline fun <T> JSONArray?.mapObjects(f: (JSONObject) -> T): List<T> =
    if (this == null) emptyList() else (0 until length()).map { f(getJSONObject(it)) }

object SummaryJson {
    fun parse(text: String): Summary = parse(JSONObject(text))

    fun parse(o: JSONObject): Summary {
        val water = o.getJSONObject("water")
        val g = o.optJSONObject("groceries")
        return Summary(
            date = o.getString("date"),
            now = o.getString("now"),
            name = o.optString("name", ""),
            privacy = o.optString("privacy", "private"),
            score = o.optInt("score", 0),
            closed = o.optBoolean("closed", false),
            left = o.optInt("left", 0),
            streak = if (o.isNull("streak") || !o.has("streak")) null else o.getInt("streak"),
            rings = o.optJSONArray("rings").mapObjects { Ring(it.getString("k"), it.getInt("v"), it.getInt("t"), it.getDouble("p")) },
            waterMl = water.getInt("ml"),
            waterTarget = water.getInt("target"),
            waterBehind = water.getInt("behind"),
            next = o.optJSONArray("next").mapObjects {
                when (it.getString("kind")) {
                    "dose" -> Next.Dose(it.getString("medicineId"), it.getString("time"), it.optBoolean("overdue"), it.optString("label", "Medicine"), it.str("strength"))
                    "water" -> Next.Water(it.getInt("ml"), it.getInt("target"), it.getInt("behind"))
                    "meal" -> Next.Meal(it.getString("meal"))
                    "task" -> Next.Task(it.getString("id"), it.getString("title"), it.str("start"), it.optBoolean("overdue"))
                    else -> Next.Check
                }
            },
            arc = o.optJSONArray("arc").mapObjects { Dot(it.getString("t"), it.getString("k")) },
            groceries = g?.optJSONArray("items").let { arr -> if (g == null) null else arr.mapObjects { Grocery(it.getString("id"), it.getString("name"), it.str("qty")) } },
            groceryOpen = g?.intOr("open", 0),
            generatedAt = runCatching { Instant.parse(o.getString("generatedAt")).toEpochMilli() }.getOrDefault(0L),
            refreshAt = runCatching { Instant.parse(o.getString("refreshAt")).toEpochMilli() }.getOrDefault(0L),
            food = o.optJSONObject("food")?.let { Food(it.getInt("kcal"), it.intOrNull("goal"), it.getInt("protein"), it.intOrNull("proteinGoal"), it.getInt("carbs"), it.getInt("fat")) },
            weight = o.optJSONObject("weight")?.let { Weight(it.dblOrNull("kg"), it.dblOrNull("target"), it.dblOrNull("change7"), it.strOrNull("session")) },
            steps = o.optJSONObject("steps")?.let {
                Steps(it.optString("day", ""), it.intOrNull("steps"), it.intOrNull("sleepMin"), it.intOrNull("restingHr"), it.intOrNull("deepMin"), it.intOrNull("target"), it.intOrNull("readiness"), it.strOrNull("reason"))
            },
            cooking = o.optJSONObject("cooking")?.let { c ->
                Cooking(
                    c.optJSONArray("plan").mapObjects { PlanMeal(it.getString("meal"), it.getString("title")) },
                    c.optJSONArray("expiring").mapObjects { Expiring(it.getString("name"), it.getInt("days")) },
                )
            },
            fitness = o.optJSONObject("fitness")?.optJSONArray("classes")?.mapObjects { ClassItem(it.getString("id"), it.getString("name"), it.getString("time"), it.str("status")) },
            upcoming = o.optJSONArray("upcoming")?.mapObjects { Upcoming(it.getString("kind"), it.getString("label"), it.getInt("days")) },
            goals = o.optJSONObject("goals")?.let { g ->
                Goals(g.optInt("pct"), g.optInt("active"), g.optInt("done"), g.optJSONArray("next").mapObjects { GoalStep(it.getString("id"), it.getString("title"), it.getString("goal"), it.optString("area", ""), it.intOrNull("days")) })
            },
            plan = o.optJSONObject("plan")?.let { p ->
                Plan(p.optJSONArray("tasks").mapObjects { PlanTask(it.getString("id"), it.getString("title"), it.str("start"), it.optInt("min", 30), it.optBoolean("done"), it.str("goal")) }, p.optInt("done"), p.optInt("total"), p.optInt("focusMin"))
            },
            chores = o.optJSONObject("chores")?.let { c ->
                Chores(c.optJSONArray("due").mapObjects { ChoreItem(it.getString("id"), it.getString("name"), it.str("emoji"), it.optInt("points", 1), it.optInt("days"), it.optString("turn", "none")) }, c.optInt("weekYou"), c.optInt("weekThem"))
            },
            jars = o.optJSONArray("jars")?.mapObjects { JarItem(it.getString("id"), it.getString("name"), it.str("emoji"), it.optInt("pct"), it.optDouble("saved"), it.optDouble("target"), it.optString("currency", "INR"), it.optBoolean("shared")) },
            recomp = o.optJSONObject("body")?.let { b -> Recomp(b.intOrNull("readiness"), b.str("call"), b.optInt("protein"), b.intOrNull("proteinGoal"), b.dblOrNull("kgPerWeek"), b.optInt("liftDays"), b.optJSONObject("climb")?.let { c -> Climb(c.optInt("pct"), c.optDouble("target"), c.dblOrNull("nextCamp")) }) },
            reading = o.optJSONArray("reading")?.mapObjects { Book(it.getString("id"), it.getString("title"), it.optString("kind", "book"), it.intOrNull("pct"), it.optInt("page"), it.intOrNull("total")) },
            calendar = o.optJSONObject("calendar")?.let { c ->
                Calendar(
                    error = c.optBoolean("error"), count = c.optInt("count"), busyMin = c.optInt("busyMin"), level = c.optString("level", "free"),
                    inProgress = c.optBoolean("inProgress"), minutesToNext = c.intOrNull("minutesToNext"),
                    events = c.optJSONArray("events").mapObjects { Meeting(it.getString("title"), it.getString("start"), it.getString("end"), it.optBoolean("allDay"), it.optBoolean("online"), it.optBoolean("tentative")) },
                    free = c.optJSONArray("free").mapObjects { Slot(it.getString("start"), it.getString("end")) },
                    tips = c.optJSONArray("tips").let { a -> if (a == null) emptyList() else List(a.length()) { i -> a.getString(i) } },
                )
            },
        )
    }

    /** Same shape as the server's, so a cached summary parses back to an equal value. */
    fun toJson(s: Summary): JSONObject = JSONObject().apply {
        put("v", 1)
        put("generatedAt", Instant.ofEpochMilli(s.generatedAt).toString())
        put("refreshAt", Instant.ofEpochMilli(s.refreshAt).toString())
        put("date", s.date); put("now", s.now); put("name", s.name); put("privacy", s.privacy)
        put("score", s.score); put("closed", s.closed); put("left", s.left)
        put("streak", s.streak ?: JSONObject.NULL)
        put("rings", JSONArray(s.rings.map { JSONObject().put("k", it.k).put("v", it.v).put("t", it.t).put("p", it.p) }))
        put("water", JSONObject().put("ml", s.waterMl).put("target", s.waterTarget).put("behind", s.waterBehind))
        put("next", JSONArray(s.next.map {
            when (it) {
                is Next.Dose -> JSONObject().put("kind", "dose").put("medicineId", it.medicineId).put("time", it.time).put("overdue", it.overdue).put("label", it.label).put("strength", it.strength ?: JSONObject.NULL)
                is Next.Water -> JSONObject().put("kind", "water").put("ml", it.ml).put("target", it.target).put("behind", it.behind)
                is Next.Meal -> JSONObject().put("kind", "meal").put("meal", it.meal)
                Next.Check -> JSONObject().put("kind", "check")
                is Next.Task -> JSONObject().put("kind", "task").put("id", it.id).put("title", it.title).put("start", it.start ?: JSONObject.NULL).put("overdue", it.overdue)
            }
        }))
        put("arc", JSONArray(s.arc.map { JSONObject().put("t", it.t).put("k", it.k) }))
        s.food?.let { put("food", JSONObject().put("kcal", it.kcal).put("goal", it.goal ?: JSONObject.NULL).put("protein", it.protein).put("proteinGoal", it.proteinGoal ?: JSONObject.NULL).put("carbs", it.carbs).put("fat", it.fat)) }
        s.weight?.let { put("weight", JSONObject().put("kg", it.kg ?: JSONObject.NULL).put("target", it.target ?: JSONObject.NULL)) }
        s.steps?.let { put("steps", JSONObject().put("day", it.day).put("steps", it.steps ?: JSONObject.NULL).put("sleepMin", it.sleepMin ?: JSONObject.NULL).put("restingHr", it.restingHr ?: JSONObject.NULL)) }
        s.cooking?.let { c ->
            put("cooking", JSONObject()
                .put("plan", JSONArray(c.plan.map { JSONObject().put("meal", it.meal).put("title", it.title) }))
                .put("expiring", JSONArray(c.expiring.map { JSONObject().put("name", it.name).put("days", it.days) })))
        }
        s.fitness?.let { list -> put("fitness", JSONObject().put("classes", JSONArray(list.map { JSONObject().put("id", it.id).put("name", it.name).put("time", it.time).put("status", it.status ?: JSONObject.NULL) }))) }
        s.calendar?.let { c ->
            put("calendar", JSONObject().put("error", c.error).put("count", c.count).put("busyMin", c.busyMin).put("level", c.level).put("inProgress", c.inProgress)
                .put("minutesToNext", c.minutesToNext ?: JSONObject.NULL)
                .put("events", JSONArray(c.events.map { JSONObject().put("title", it.title).put("start", it.start).put("end", it.end).put("allDay", it.allDay).put("online", it.online).put("tentative", it.tentative) }))
                .put("free", JSONArray(c.free.map { JSONObject().put("start", it.start).put("end", it.end) }))
                .put("tips", JSONArray(c.tips)))
        }
        s.goals?.let { g -> put("goals", JSONObject().put("pct", g.pct).put("active", g.active).put("done", g.done).put("next", JSONArray(g.next.map { JSONObject().put("id", it.id).put("title", it.title).put("goal", it.goal).put("area", it.area).put("days", it.days ?: JSONObject.NULL) }))) }
        s.plan?.let { p -> put("plan", JSONObject().put("done", p.done).put("total", p.total).put("focusMin", p.focusMin).put("tasks", JSONArray(p.tasks.map { JSONObject().put("id", it.id).put("title", it.title).put("start", it.start ?: JSONObject.NULL).put("min", it.min).put("done", it.done).put("goal", it.goal ?: JSONObject.NULL) }))) }
        s.chores?.let { c -> put("chores", JSONObject().put("weekYou", c.weekYou).put("weekThem", c.weekThem).put("due", JSONArray(c.due.map { JSONObject().put("id", it.id).put("name", it.name).put("emoji", it.emoji ?: JSONObject.NULL).put("points", it.points).put("days", it.days).put("turn", it.turn) }))) }
        s.jars?.let { list -> put("jars", JSONArray(list.map { JSONObject().put("id", it.id).put("name", it.name).put("emoji", it.emoji ?: JSONObject.NULL).put("pct", it.pct).put("saved", it.saved).put("target", it.target).put("currency", it.currency).put("shared", it.shared) })) }
        s.reading?.let { list -> put("reading", JSONArray(list.map { JSONObject().put("id", it.id).put("title", it.title).put("kind", it.kind).put("pct", it.pct ?: JSONObject.NULL).put("page", it.page).put("total", it.total ?: JSONObject.NULL) })) }
        s.recomp?.let { b -> put("body", JSONObject().put("readiness", b.readiness ?: JSONObject.NULL).put("call", b.call ?: JSONObject.NULL).put("protein", b.protein).put("proteinGoal", b.proteinGoal ?: JSONObject.NULL).put("kgPerWeek", b.kgPerWeek ?: JSONObject.NULL).put("liftDays", b.liftDays).put("climb", b.climb?.let { c -> JSONObject().put("pct", c.pct).put("target", c.target).put("nextCamp", c.nextCamp ?: JSONObject.NULL) } ?: JSONObject.NULL)) }
        s.upcoming?.let { list -> put("upcoming", JSONArray(list.map { JSONObject().put("kind", it.kind).put("label", it.label).put("days", it.days) })) }
        s.groceries?.let { items ->
            put("groceries", JSONObject().put("open", s.groceryOpen ?: items.size).put("items", JSONArray(items.map { JSONObject().put("id", it.id).put("name", it.name).put("qty", it.qty ?: JSONObject.NULL) })))
        }
    }

    /** A reply that leaves out blocks (streak, groceries) keeps what we already had for them. */
    fun merge(old: Summary?, incoming: Summary) = incoming.copy(
        streak = incoming.streak ?: old?.streak,
        groceries = incoming.groceries ?: old?.groceries,
        groceryOpen = incoming.groceryOpen ?: old?.groceryOpen,
        food = incoming.food ?: old?.food,
        weight = incoming.weight ?: old?.weight,
        steps = incoming.steps ?: old?.steps,
        cooking = incoming.cooking ?: old?.cooking,
        fitness = incoming.fitness ?: old?.fitness,
        upcoming = incoming.upcoming ?: old?.upcoming,
        goals = incoming.goals ?: old?.goals,
        plan = incoming.plan ?: old?.plan,
        chores = incoming.chores ?: old?.chores,
        jars = incoming.jars ?: old?.jars,
        reading = incoming.reading ?: old?.reading,
        recomp = incoming.recomp ?: old?.recomp,
        // A failed calendar fetch keeps yesterday's good list rather than blanking the widget.
        calendar = if (incoming.calendar?.error == true && old?.calendar != null) old.calendar else incoming.calendar ?: old?.calendar,
    )
}

/**
 * The Body today widget's lines, most important first (the widget shows as many as fit): readiness and what pulled
 * it down, steps against the target, last night's sleep against 7 hours, weight and its week, the plan's session.
 */
object BodyLines {
    data class L(val label: String, val value: String, val path: String, val progress: Double? = null, val warn: Boolean = false)

    fun of(s: Steps?, w: Weight?, today: String): List<L> = buildList {
        s?.readiness?.let { r -> add(L("Readiness $r", s.reason ?: when { r >= 70 -> "ready"; r >= 50 -> "steady"; else -> "take it easy" }, "/wearables", warn = r < 50)) }
        if (s != null && (s.steps != null || s.target != null)) {
            val n = s.steps ?: 0
            val label = if (s.day.isNotEmpty() && s.day != today) "Steps (${s.day.takeLast(5)})" else "Steps"
            add(L(label, if (s.target != null) "%,d / %,d".format(n, s.target) else "%,d".format(n), "/wearables", s.target?.let { (n.toDouble() / it).coerceIn(0.0, 1.0) }))
        }
        s?.sleepMin?.let { m -> add(L("Sleep", hoursMinutes(m) + (s.deepMin?.let { " · deep ${it}m" } ?: ""), "/wearables", warn = m < 390)) }
        w?.kg?.let { kg -> add(L("Weight", "%.1f kg".format(kg) + (w.change7?.let { c -> " · %s%.1f".format(if (c > 0) "+" else if (c < 0) "−" else "±", kotlin.math.abs(c)) } ?: ""), "/body")) }
        w?.session?.let { add(L("Plan", it, "/body/plan")) }
    }
}
