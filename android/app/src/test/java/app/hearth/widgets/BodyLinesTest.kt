package app.hearth.widgets

import app.hearth.widgets.model.BodyLines
import app.hearth.widgets.model.Steps
import app.hearth.widgets.model.Weight
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BodyLinesTest {
    private val today = "2027-01-04"

    @Test fun mostImportantFirstWithTargetsAndReasons() {
        val s = Steps(today, 3120, 352, 63, deepMin = 48, target = 7300, readiness = 41, reason = "Resting HR 5 above usual")
        val w = Weight(80.3, 72.0, change7 = -0.6, session = "Full body · 45 min")
        val l = BodyLines.of(s, w, today)
        assertEquals(listOf("Readiness 41", "Steps", "Sleep", "Weight", "Plan"), l.map { it.label })
        assertEquals("Resting HR 5 above usual", l[0].value)
        assertTrue(l[0].warn)
        assertEquals("3,120 / 7,300", l[1].value)
        assertEquals(3120.0 / 7300, l[1].progress!!, 1e-9)
        assertEquals("5h 52m · deep 48m", l[2].value)
        assertTrue(l[2].warn)
        assertEquals("80.3 kg · −0.6", l[3].value)
    }

    @Test fun olderServerOrNoBandStillWorks() {
        // An older summary: no target, readiness or session; yesterday's steps say which day.
        val l = BodyLines.of(Steps("2027-01-03", 8000, null, null), Weight(70.0, null), today)
        assertEquals(listOf("Steps (01-03)", "Weight"), l.map { it.label })
        assertEquals("8,000", l[0].value)
        assertEquals(null, l[0].progress)
        assertEquals(emptyList<BodyLines.L>(), BodyLines.of(null, null, today))
    }
}
