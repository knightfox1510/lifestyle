package app.hearth.widgets

import app.hearth.widgets.alarm.Alarm
import app.hearth.widgets.alarm.AlarmItem
import app.hearth.widgets.alarm.AlarmJson
import app.hearth.widgets.alarm.AlarmSettings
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
}
