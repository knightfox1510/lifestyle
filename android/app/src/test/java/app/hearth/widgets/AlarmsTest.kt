package app.hearth.widgets

import app.hearth.widgets.alarm.Alarm
import app.hearth.widgets.alarm.AlarmItem
import app.hearth.widgets.alarm.AlarmJson
import app.hearth.widgets.alarm.AlarmSettings
import app.hearth.widgets.alarm.AlarmText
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

    private fun item(id: String, supp: Boolean = false) = AlarmItem(id, "08:00", "2027-01-10", id, "1 tablet", null, supp = supp)

    @Test fun supplementsStayOffUntilTicked() {
        val plan = listOf(Alarm("supp:2027-01-10:08:00", "supp", 5000, "2027-01-10", "08:00", "2 supplements", "", listOf(item("d3", true), item("b12", true))))
        assertEquals(emptyList<String>(), AlarmSettings(on = true).toSchedule(plan, 1000).map { it.id })
        assertEquals(listOf("supp:2027-01-10:08:00"), AlarmSettings(on = true, kinds = setOf("dose", "supp")).toSchedule(plan, 1000).map { it.id })
    }

    @Test fun aSupplementAtTheSameMinuteJoinsTheMedicineAlarm() {
        val plan = listOf(
            Alarm("dose:2027-01-10:08:00", "dose", 5000, "2027-01-10", "08:00", "Thyronorm", "2 tablets", listOf(item("thy")), speak = "Time for your medicine."),
            Alarm("supp:2027-01-10:08:00", "supp", 5000, "2027-01-10", "08:00", "Vitamin D3", "Vitamin D3", listOf(item("d3", true)), speak = "Time for your supplements."),
            Alarm("supp:2027-01-10:22:00", "supp", 9000, "2027-01-10", "22:00", "Magnesium", "", listOf(item("mg", true))),
        )
        val s = AlarmSettings(on = true, kinds = setOf("dose", "supp"))
        val out = s.toSchedule(plan, 1000)
        assertEquals(listOf("dose:2027-01-10:08:00", "supp:2027-01-10:22:00"), out.map { it.id })
        assertEquals(listOf("thy" to false, "d3" to true), out[0].items.map { it.medicineId to it.supp })
        assertEquals("Time for your medicine. Time for your supplements.", out[0].speak)
        // With medicine alarms off, the supplement rings on its own.
        assertEquals(listOf("supp:2027-01-10:08:00", "supp:2027-01-10:22:00"), AlarmSettings(on = true, kinds = setOf("supp")).toSchedule(plan, 1000).map { it.id })
        // The supp flag survives a save.
        assertEquals(out, AlarmJson.parse(AlarmJson.toJson(out)))
    }

    @Test fun alarmScreenWordsInTheAppLanguage() {
        assertEquals("ले ली · 3 में से 2", AlarmText.t("hi", "Taken · {n} of {total}", "n" to 2, "total" to 3))
        assertEquals("Taken · 2 of 3", AlarmText.t("en", "Taken · {n} of {total}", "n" to 2, "total" to 3))
        assertEquals("1 medicine + 2 supplements", AlarmText.mixTitle("en", 1, 2))
        assertEquals("2 दवाएँ + 1 सप्लीमेंट", AlarmText.mixTitle("hi", 2, 1))
        assertEquals(25, AlarmText.lateMinutes(0 + 1, 25 * 60_000L + 1))
        assertNull(AlarmText.lateMinutes(1000, 1000 + 60_000L))
    }

    @Test fun familyAlertsRingUnlessTurnedOffAndNeverJoinYourOwn() {
        val plan = listOf(
            Alarm("dose:2027-01-10:08:00", "dose", 5000, "2027-01-10", "08:00", "Metformin", "", listOf(item("met"))),
            Alarm("watch:riya:with:supp:2027-01-10:08:00", "supp", 5000, "2027-01-10", "08:00", "Vitamin D3 (for Riya)", "", listOf(item("d3", true).copy(ownerId = "riya"))),
            Alarm("watch:riya:late30:fast:t1:2027-01-11", "family", 6000, "2027-01-10", "22:00", "Riya: HbA1c", "", emptyList()),
        )
        val s = AlarmSettings(on = true, kinds = setOf("dose", "supp"))
        val out = s.toSchedule(plan, 1000)
        // Ringing even though "family" isn't a kind ticked here, and kept apart from your own 08:00 dose.
        assertEquals(listOf("dose:2027-01-10:08:00", "watch:riya:with:supp:2027-01-10:08:00", "watch:riya:late30:fast:t1:2027-01-11"), out.map { it.id })
        assertEquals(1, out[0].items.size)
        assertEquals(listOf("dose:2027-01-10:08:00"), s.copy(family = false).toSchedule(plan, 1000).map { it.id })
    }
}
