package app.hearth.widgets

import app.hearth.widgets.data.Pairing
import app.hearth.widgets.model.Next
import app.hearth.widgets.model.Optimistic
import app.hearth.widgets.model.SummaryJson
import app.hearth.widgets.model.inDays
import app.hearth.widgets.model.lateText
import app.hearth.widgets.model.litres
import app.hearth.widgets.model.time12
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same example as docs/WIDGETS.md, so the app and the server stay in step. */
private const val SAMPLE = """
{
  "v": 1, "generatedAt": "2026-12-18T08:50:00.000Z", "refreshAt": "2026-12-18T09:05:00.000Z",
  "date": "2026-12-18", "now": "14:20", "name": "Gaurav", "privacy": "private",
  "score": 55, "closed": false, "left": 3, "streak": 12,
  "rings": [
    {"k": "water", "v": 600, "t": 2000, "p": 0.3},
    {"k": "food", "v": 2, "t": 3, "p": 0.67},
    {"k": "meds", "v": 1, "t": 3, "p": 0.33},
    {"k": "check", "v": 0, "t": 1, "p": 0}
  ],
  "water": {"ml": 600, "target": 2000, "behind": 500},
  "next": [
    {"kind": "dose", "medicineId": "m1", "time": "13:00", "overdue": true, "label": "Medicine", "strength": null},
    {"kind": "water", "ml": 600, "target": 2000, "behind": 500},
    {"kind": "meal", "meal": "lunch"},
    {"kind": "check"}
  ],
  "arc": [{"t": "08:10", "k": "water"}, {"t": "13:15", "k": "food"}],
  "groceries": {"open": 2, "items": [{"id": "g1", "name": "Tomatoes", "qty": null}, {"id": "g2", "name": "Curd", "qty": "1 kg"}]}
}
"""

class SummaryTest {
    private val s = SummaryJson.parse(SAMPLE)

    @Test fun parsesTheServerShape() {
        assertEquals("Gaurav", s.name)
        assertEquals(12, s.streak)
        assertEquals(4, s.rings.size)
        assertEquals(4, s.next.size)
        assertEquals(Next.Dose("m1", "13:00", true, "Medicine", null), s.next[0])
        assertEquals(2, s.groceries?.size)
        assertEquals("1 kg", s.groceries?.get(1)?.qty)
        assertEquals(java.time.Instant.parse("2026-12-18T08:50:00Z").toEpochMilli(), s.generatedAt)
    }

    @Test fun recompBlockParsesAndRoundTrips() {
        val withBody = SummaryJson.parse(org.json.JSONObject(SAMPLE).apply { put("body", org.json.JSONObject("""{"readiness": 78, "call": "hard", "protein": 102, "proteinGoal": 128, "kgPerWeek": -0.4, "liftDays": 2}""")) }.toString())
        assertEquals(78, withBody.recomp?.readiness)
        assertEquals("hard", withBody.recomp?.call)
        assertEquals(-0.4, withBody.recomp?.kgPerWeek ?: 0.0, 0.001)
        assertEquals(withBody, SummaryJson.parse(SummaryJson.toJson(withBody)))
        val none = SummaryJson.parse(org.json.JSONObject(SAMPLE).apply { put("body", org.json.JSONObject("""{"readiness": null, "call": null, "protein": 0, "proteinGoal": null, "kgPerWeek": null, "liftDays": 0}""")) }.toString())
        assertNull(none.recomp?.readiness)
        assertNull(none.recomp?.climb)
        val climbing = SummaryJson.parse(org.json.JSONObject(SAMPLE).apply { put("body", org.json.JSONObject("""{"readiness": null, "call": null, "protein": 0, "proteinGoal": null, "kgPerWeek": null, "liftDays": 0, "climb": {"pct": 33, "target": 76, "nextCamp": 79}}""")) }.toString())
        assertEquals(33, climbing.recomp?.climb?.pct)
        assertEquals(79.0, climbing.recomp?.climb?.nextCamp ?: 0.0, 0.001)
        assertEquals(climbing, SummaryJson.parse(SummaryJson.toJson(climbing)))
    }

    @Test fun tasksInNextUpParseAndTickOff() {
        val o = org.json.JSONObject(SAMPLE)
        o.getJSONArray("next").put(org.json.JSONObject("""{"kind": "task", "id": "t1", "title": "Send the deck", "start": "14:30", "overdue": false}"""))
        val withTask = SummaryJson.parse(o.toString())
        assertEquals(Next.Task("t1", "Send the deck", "14:30", false), withTask.next.last())
        assertEquals(withTask, SummaryJson.parse(SummaryJson.toJson(withTask)))
        assertFalse(Optimistic.taskDone(withTask, "t1", true).next.any { it is Next.Task })
    }

    @Test fun cacheRoundTripsExactly() {
        assertEquals(s, SummaryJson.parse(SummaryJson.toJson(s)))
    }

    @Test fun nullStreakAndMissingGroceriesAreKept() {
        val bare = SummaryJson.parse(org.json.JSONObject(SAMPLE).apply { remove("groceries"); put("streak", org.json.JSONObject.NULL) })
        assertNull(bare.streak)
        assertNull(bare.groceries)
        val merged = SummaryJson.merge(s, bare)
        assertEquals(12, merged.streak)
        assertEquals(2, merged.groceries?.size)
    }

    @Test fun waterTapMovesRingsAndClearsTheNudge() {
        val after = Optimistic.water(s, 500)
        assertEquals(1100, after.waterMl)
        assertEquals(0.55, after.ring("water")!!.p, 1e-9)
        assertEquals(0, after.waterBehind)
        assertTrue(after.next.none { it is Next.Water })
        assertEquals("water", after.arc.last().k)
    }

    @Test fun waterTapKeepsTheNudgeWhileStillFarBehind() {
        val after = Optimistic.water(s, 250)
        assertEquals(250, after.waterBehind)
        assertEquals(850, (after.next.first { it is Next.Water } as Next.Water).ml)
    }

    @Test fun takingADoseRemovesItAndFillsTheRing() {
        val after = Optimistic.dose(s, "m1", "13:00")
        assertTrue(after.next.none { it is Next.Dose })
        assertEquals(2, after.ring("meds")!!.v)
        // A second tap on the same dose changes nothing more.
        assertEquals(after.ring("meds"), Optimistic.dose(after, "m1", "13:00").ring("meds"))
    }

    @Test fun ringsDriveScoreAndClosedDay() {
        val done = s.copy(rings = s.rings.map { it.copy(v = it.t, p = 1.0) }, left = 0)
        val after = Optimistic.water(done, 250)
        assertEquals(100, after.score)
        assertTrue(after.closed)
        assertFalse(s.closed)
    }

    @Test fun groceryTickAndAdd() {
        val ticked = Optimistic.groceryTicked(s, "g1")
        assertEquals(listOf("g2"), ticked.groceries!!.map { it.id })
        assertEquals(1, ticked.groceryOpen)
        val added = Optimistic.groceryAdded(ticked, "g3", "Atta")
        assertEquals(listOf("g2", "g3"), added.groceries!!.map { it.id })
        assertEquals(added, Optimistic.groceryAdded(added, "g3", "Atta"))
    }

    @Test fun formatting() {
        assertEquals("1:00 pm", time12("13:00"))
        assertEquals("12:05 am", time12("00:05"))
        assertEquals("12:30 pm", time12("12:30"))
        assertEquals("1.3 L", litres(1250))
        assertEquals("600 ml", litres(600))
        assertEquals("1h late", lateText("14:20", "13:00"))
        assertEquals("20 min late", lateText("14:20", "14:00"))
        assertEquals("", lateText("14:20", "15:00"))
    }

    @Test fun onlyHttpsHostsAreAccepted() {
        assertEquals("https://hearth.example.com", Pairing.normalizeHost("hearth.example.com/"))
        assertEquals("https://hearth.example.com:8443", Pairing.normalizeHost("https://hearth.example.com:8443/x"))
        assertNull(Pairing.normalizeHost("http://hearth.example.com"))
        assertNull(Pairing.normalizeHost(""))
        assertTrue(Pairing.looksLikeToken("hw_" + "a".repeat(43)))
        assertFalse(Pairing.looksLikeToken("hth_" + "a".repeat(43)))
    }

    private fun withExtras() = SummaryJson.parse(org.json.JSONObject(SAMPLE).apply {
        put("food", org.json.JSONObject("""{"kcal":1200,"goal":2000,"protein":60,"proteinGoal":None,"carbs":100,"fat":40}""".replace("None", "null")))
        put("weight", org.json.JSONObject("""{"kg":71.4,"target":68}"""))
        put("steps", org.json.JSONObject("""{"day":"2026-12-17","steps":8000,"sleepMin":430,"restingHr":null}"""))
        put("cooking", org.json.JSONObject("""{"plan":[{"meal":"dinner","title":"Dal"}],"expiring":[{"name":"Milk","days":1}]}"""))
        put("fitness", org.json.JSONObject("""{"classes":[{"id":"c1","name":"Yoga","time":"07:00","status":null}]}"""))
        put("upcoming", org.json.JSONArray("""[{"kind":"document","label":"Passport expires","days":12}]"""))
    })

    @Test fun parsesAndRoundTripsTheExtraBlocks() {
        val e = withExtras()
        assertEquals(1200, e.food?.kcal)
        assertNull(e.food?.proteinGoal)
        assertEquals(71.4, e.weight?.kg!!, 0.001)
        assertEquals(430, e.steps?.sleepMin)
        assertNull(e.steps?.restingHr)
        assertEquals("Milk", e.cooking?.expiring?.first()?.name)
        assertEquals(12, e.upcoming?.first()?.days)
        assertEquals(e, SummaryJson.parse(SummaryJson.toJson(e)))
    }

    @Test fun plainSummaryHasNoExtras() {
        assertNull(s.food); assertNull(s.fitness); assertNull(s.upcoming)
    }

    @Test fun workoutStatusIsOptimistic() {
        val e = withExtras()
        assertEquals("done", Optimistic.classStatus(e, "c1", "done").fitness?.first()?.status)
        assertNull(Optimistic.classStatus(Optimistic.classStatus(e, "c1", "done"), "c1", null).fitness?.first()?.status)
    }

    @Test fun refreshKeepsExtrasTheNewResponseLeftOut() {
        val e = withExtras()
        assertEquals(e.food, SummaryJson.merge(e, s).food)
    }

    @Test fun dayWords() {
        assertEquals("today", inDays(0)); assertEquals("tomorrow", inDays(1)); assertEquals("in 5 days", inDays(5)); assertEquals("3 days ago", inDays(-3))
    }

    @Test fun calendarBlockParsesRoundTripsAndSurvivesAFailedRefresh() {
        val good = SummaryJson.parse(org.json.JSONObject(SAMPLE).apply {
            put("calendar", org.json.JSONObject("""{"error":false,"count":2,"busyMin":150,"level":"busy","inProgress":false,"minutesToNext":25,
              "events":[{"title":"Meeting","start":"10:00","end":"11:00","allDay":false,"online":true,"tentative":false}],
              "free":[{"start":"11:00","end":"13:00"}],"tips":["Take your 1 pm dose before 12:30 pm."]}"""))
        })
        assertEquals(25, good.calendar?.minutesToNext)
        assertEquals("Meeting", good.calendar?.events?.first()?.title)
        assertEquals(good, SummaryJson.parse(SummaryJson.toJson(good)))
        val failed = good.copy(calendar = good.calendar!!.copy(error = true, events = emptyList(), count = 0))
        assertEquals(good.calendar, SummaryJson.merge(good, failed).calendar)
        assertNull(SummaryJson.merge(null, s).calendar)
    }

    private fun planner() = SummaryJson.parse(org.json.JSONObject(SAMPLE).apply {
        put("goals", org.json.JSONObject("""{"pct":40,"active":2,"done":1,"next":[{"id":"s1","title":"Draft outline","goal":"Write a book","area":"work","days":2},{"id":"s2","title":"Book flights","goal":"Trip","area":"joy","days":null}]}"""))
        put("plan", org.json.JSONObject("""{"done":1,"total":2,"focusMin":25,"tasks":[{"id":"t1","title":"Email","start":"09:30","min":30,"done":false,"goal":null},{"id":"t2","title":"Gym","start":null,"min":45,"done":true,"goal":"Fit"}]}"""))
        put("chores", org.json.JSONObject("""{"weekYou":5,"weekThem":9,"due":[{"id":"c1","name":"Bins","emoji":"🗑️","points":3,"days":-1,"turn":"you"}]}"""))
        put("jars", org.json.JSONArray("""[{"id":"j1","name":"Trip","emoji":null,"pct":25,"saved":250.0,"target":1000.0,"currency":"INR","shared":true}]"""))
        put("reading", org.json.JSONArray("""[{"id":"b1","title":"Dune","kind":"book","pct":null,"page":40,"total":null}]"""))
    })

    @Test fun plannerBlocksParseAndRoundTrip() {
        val p = planner()
        assertEquals(2, p.goals?.next?.size)
        assertNull(p.goals?.next?.get(1)?.days)
        assertEquals("Gym", p.plan?.tasks?.get(1)?.title)
        assertEquals("you", p.chores?.due?.first()?.turn)
        assertTrue(p.jars!!.first().shared)
        assertNull(p.reading!!.first().pct)
        assertEquals(p, SummaryJson.parse(SummaryJson.toJson(p)))
    }

    @Test fun tickingAStepTaskOrChoreShowsAtOnce() {
        val p = planner()
        assertEquals(listOf("s2"), Optimistic.stepDone(p, "s1").goals!!.next.map { it.id })
        val t = Optimistic.taskDone(p, "t1", true).plan!!
        assertEquals(2, t.done)
        assertEquals(0, Optimistic.taskDone(p, "t2", false).plan!!.done)
        val c = Optimistic.choreDone(p, "c1").chores!!
        assertTrue(c.due.isEmpty())
        assertEquals(8, c.weekYou)
        assertEquals(p, Optimistic.stepDone(p, "nope"))
    }

    @Test fun aReplyWithoutPlannerBlocksKeepsWhatWeHad() {
        val m = SummaryJson.merge(planner(), s)
        assertEquals(planner().goals, m.goals)
        assertEquals(planner().jars, m.jars)
    }
}
