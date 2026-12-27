package app.hearth.widgets

import app.hearth.widgets.health.HealthDay
import app.hearth.widgets.health.HealthDays
import app.hearth.widgets.health.SleepSession
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class HealthDaysTest {
    private val d = LocalDate.parse("2027-01-04")

    @Test fun sleepCountsOnTheWakeDayAndTheBiggerAppWins() {
        val s = HealthDays.sleepByDay(listOf(
            SleepSession(d, "Zepp", 420, 80),
            SleepSession(d, "Phone", 380, 0),
            SleepSession(d, "Zepp", 30, 0), // a nap
            SleepSession(d.plusDays(1), "Zepp", 400, 70),
        ))
        assertEquals(450 to 80, s[d])
        assertEquals(400 to 70, s[d.plusDays(1)])
    }

    @Test fun hrvIsTheDaysAverage() {
        assertEquals(mapOf(d to 43), HealthDays.averageByDay(listOf(d to 40.0, d to 46.0)))
    }

    @Test fun knownAppsGetFriendlyNames() {
        assertEquals("Zepp", HealthDays.appName("com.huami.watch.hmwatchmanager"))
        assertEquals("Samsung Health", HealthDays.appName("com.sec.android.app.shealth"))
        assertEquals("Someapp", HealthDays.appName("com.example.someapp"))
    }

    @Test fun onlyFieldsThatWereReadAreSent() {
        val j = HealthDays.toJson(listOf(HealthDay(d, steps = 8123, sleepMinutes = 412), HealthDay(d.plusDays(1))), listOf("Zepp", "Zepp"), listOf("steps", "sleep"))
        val days = j.getJSONArray("days")
        assertEquals(1, days.length())
        val first = days.getJSONObject(0)
        assertEquals(8123, first.getInt("steps"))
        assertFalse(first.has("hrv_ms"))
        assertEquals(1, j.getJSONArray("sources").length())
    }

    @Test fun lastDataDayIgnoresEmptyDays() {
        assertEquals(d, HealthDays.lastDataDay(listOf(HealthDay(d, steps = 500), HealthDay(d.plusDays(1), steps = 0))))
        assertNull(HealthDays.lastDataDay(emptyList()))
    }
}
