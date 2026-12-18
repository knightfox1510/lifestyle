package app.hearth.widgets

import app.hearth.widgets.data.Pairing
import app.hearth.widgets.model.Next
import app.hearth.widgets.model.Optimistic
import app.hearth.widgets.model.SummaryJson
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
}
