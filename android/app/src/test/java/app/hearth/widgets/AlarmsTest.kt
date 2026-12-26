package app.hearth.widgets

import app.hearth.widgets.alarm.Alarm
import app.hearth.widgets.alarm.AlarmItem
import app.hearth.widgets.alarm.AlarmJson
import app.hearth.widgets.alarm.AlarmSettings
import app.hearth.widgets.alarm.Wake
import java.util.Calendar
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AlarmsTest {
    private val server = """{"alarms":[
      {"id":"dose:2027-01-10:20:00","kind":"dose","at":2000,"date":"2027-01-10","time":"20:00","title":"2 medicines","body":"Metformin · 1 tablet\nThyronorm · 2 tablets",
       "items":[{"medicineId":"b","time":"20:00","date":"2027-01-10","label":"Metformin","dose":"1 tablet","note":null},
                {"medicineId":"a","time":"20:00","date":"2027-01-10","label":"Thyronorm","dose":"2 tablets","note":"Day 3 of 14"}]},
      {"id":"fast:t1:2027-01-11","kind":"fast","at":3000,"date":"2027-01-10","time":"22:00","title":"Stop eating now","body":"HbA1c at 08:00. Water is fine.","items":[]},
      {"id":"bad"}
    ]}"""

    @Test fun parsesAlarmsAndSkipsBadOnes() {
        val list = AlarmJson.parse(JSONObject(server))
        assertEquals(2, list.size)
        assertEquals(listOf("Metformin", "Thyronorm"), list[0].items.map { it.label })
        assertNull(list[0].items[0].note)
        assertEquals("Day 3 of 14", list[0].items[1].note)
    }

    @Test fun readsPillLookStockAndSpeech() {
        val json = JSONObject("""{"alarms":[{"id":"d","kind":"dose","at":1,"date":"2027-01-10","time":"20:00","title":"Augmentin","body":"1 tablet","speak":"Time for your medicine: 1 tablet of Augmentin.",
          "items":[{"medicineId":"a","time":"20:00","date":"2027-01-10","label":"Augmentin","dose":"1 tablet","note":"Last dose of the course","shape":"capsule","color":"#D9453B","stock":3,"low":true,"last":true}]}]}""")
        val a = AlarmJson.parse(json).single()
        assertEquals("Time for your medicine: 1 tablet of Augmentin.", a.speak)
        val i = a.items.single()
        assertEquals(listOf("capsule", "#D9453B"), listOf(i.shape, i.color))
        assertEquals(3, i.stock)
        assertEquals(true, i.low && i.last)
        assertEquals(a, AlarmJson.parse(AlarmJson.toJson(listOf(a))).single())
    }

    @Test fun oldPlansWithoutTheNewFieldsStillRead() {
        val i = AlarmJson.parse(JSONObject(server))[0].items[0]
        assertEquals(listOf("round", null, false), listOf(i.shape, i.stock, i.last))
    }

    @Test fun roundTrips() {
        val list = AlarmJson.parse(JSONObject(server))
        assertEquals(list, AlarmJson.parse(AlarmJson.toJson(list)))
    }

    @Test fun schedulesOnlyEnabledFutureAlarmsSoonestFirst() {
        val a = { id: String, kind: String, at: Long -> Alarm(id, kind, at, "", "", id, "", emptyList<AlarmItem>()) }
        val all = listOf(a("late", "dose", 5000), a("past", "dose", 500), a("fast", "fast", 3000), a("leave", "leave", 4000))
        assertEquals(emptyList<String>(), AlarmSettings(on = false).toSchedule(all, 1000).map { it.id })
        assertEquals(listOf("fast", "leave", "late"), AlarmSettings(on = true).toSchedule(all, 1000).map { it.id })
        assertEquals(listOf("late"), AlarmSettings(on = true, kinds = setOf("dose")).toSchedule(all, 1000).map { it.id })
        assertEquals(listOf("fast"), AlarmSettings(on = true).toSchedule(all, 1000, max = 1).map { it.id })
    }

    @Test fun wakeUsesTheWeekendTimeOnSaturdayAndSunday() {
        val s = AlarmSettings(wakeWeekday = "06:30", wakeWeekend = "08:30")
        assertEquals("06:30", Wake.timeFor(s, Calendar.FRIDAY))
        assertEquals("08:30", Wake.timeFor(s, Calendar.SATURDAY))
        assertEquals("08:30", Wake.timeFor(s, Calendar.SUNDAY))
    }

    @Test fun wakeSaysWhatsFirstThatMorning() {
        val a = { id: String, date: String, time: String, title: String -> Alarm(id, "dose", 0, date, time, title, "", emptyList()) }
        val plan = listOf(a("1", "2027-01-10", "06:00", "Too early"), a("2", "2027-01-10", "08:00", "2 medicines"), a("3", "2027-01-10", "10:00", "HbA1c at 10:00"), a("4", "2027-01-10", "15:00", "Afternoon"), a("5", "2027-01-11", "08:00", "Tomorrow"))
        assertEquals("Good morning" to "First up: 08:00 2 medicines; 10:00 HbA1c at 10:00", Wake.summary(plan, "2027-01-10", "07:00", "en"))
        assertEquals("Nothing planned this morning.", Wake.summary(emptyList(), "2027-01-10", "07:00", "en").second)
        assertEquals("सुप्रभात", Wake.summary(plan, "2027-01-10", "07:00", "hi").first)
    }

    @Test fun carerItemsKeepTheirOwner() {
        val json = JSONObject("""{"alarms":[{"id":"care:o:dose:2027-01-10:08:00","kind":"dose","at":1,"date":"2027-01-10","time":"08:00","title":"For Riya: Thyronorm","body":"2 tablets","speak":"",
          "items":[{"medicineId":"a","time":"08:00","date":"2027-01-10","label":"Thyronorm","dose":"2 tablets","note":null,"ownerId":"owner-1"}]}]}""")
        val a = AlarmJson.parse(json).single()
        assertEquals("owner-1", a.items.single().ownerId)
        assertEquals(a, AlarmJson.parse(AlarmJson.toJson(listOf(a))).single())
    }
}
