package app.hearth.widgets

import app.hearth.widgets.health.HealthDay
import app.hearth.widgets.health.HealthDays
import app.hearth.widgets.health.SleepSession
import app.hearth.widgets.health.Workout
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HealthDaysTest {
    private val d = LocalDate.parse("2027-01-04")

    @Test fun workoutsDropShortOnesAndOverlaps() {
        val t0 = 1_800_000_000_000L
        val got = HealthDays.workouts(listOf(
            Workout(d, t0, 45, 70), // gym, from the band
            Workout(d, t0 + 5 * 60_000L, 40, 70), // the same gym session, from the phone
            Workout(d, t0 + 4 * 3_600_000L, 6, 79), // a 6-minute stroll
            Workout(d, t0 + 8 * 3_600_000L, 30, 79), // an evening walk
        ))
        assertEquals(listOf(45, 30), got.map { it.minutes })
        val json = HealthDays.toJson(emptyList(), emptyList(), emptyList(), got)
        assertEquals(2, json.getJSONArray("sessions").length())
        assertEquals(t0, json.getJSONArray("sessions").getJSONObject(0).getLong("start"))
        // A generic session carries its title and steps for the server to tell what it was.
        val other = HealthDays.toJson(emptyList(), emptyList(), emptyList(), listOf(Workout(d, t0, 24, 0, "Outdoor Walking", 2600L)))
        val o = other.getJSONArray("sessions").getJSONObject(0)
        assertEquals("Outdoor Walking", o.getString("title"))
        assertEquals(2600L, o.getLong("steps"))
    }

    @Test fun napsStayOutOfTheNight() {
        assertTrue(HealthDays.isNap(40, 15))
        assertFalse(HealthDays.isNap(40, 6)) // a short night that ended at 6 am is still the night
        assertFalse(HealthDays.isNap(240, 16)) // four hours is not a nap
        val s = listOf(SleepSession(d, "Zepp", 400, 70), SleepSession(d, "Zepp", 35, 0, nap = true, startClock = "14:10"), SleepSession(d, "Zepp", 20, 0, nap = true, startClock = "17:30"))
        assertEquals(400, HealthDays.sleepByDay(s)[d]!!.first)
        assertEquals(55 to "14:10", HealthDays.napsByDay(s)[d])
        val json = HealthDays.toJson(listOf(HealthDay(d, sleepMinutes = 400, napMinutes = 55, napAt = "14:10")), emptyList(), emptyList())
        assertEquals(55, json.getJSONArray("days").getJSONObject(0).getInt("nap_minutes"))
    }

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
