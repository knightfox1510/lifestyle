package app.hearth.widgets.model

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * What the widget shows the instant you tap, before the server confirms.
 * The server's reply replaces it a moment later (or after the queue empties).
 */
object Optimistic {
    private fun rebuild(s: Summary, rings: List<Ring>): Summary {
        val left = rings.count { it.p < 1.0 }
        val score = if (rings.isEmpty()) 0 else (rings.map { it.p }.average() * 100).roundToInt()
        return s.copy(rings = rings, score = score, left = left, closed = rings.isNotEmpty() && left == 0)
    }

    fun water(s: Summary, ml: Int): Summary {
        val rings = s.rings.map {
            if (it.k == "water") {
                val v = it.v + ml
                it.copy(v = v, p = if (it.t > 0) min(1.0, v.toDouble() / it.t) else 1.0)
            } else it
        }
        val behind = max(0, s.waterBehind - ml)
        val next = s.next.mapNotNull {
            if (it is Next.Water) (if (behind < 200) null else it.copy(ml = it.ml + ml, behind = behind)) else it
        }
        return rebuild(s.copy(waterMl = s.waterMl + ml, waterBehind = behind, next = next, arc = s.arc + Dot(s.now, "water")), rings)
    }

    fun dose(s: Summary, medicineId: String, time: String): Summary {
        val had = s.next.any { it is Next.Dose && it.medicineId == medicineId && it.time == time }
        val next = s.next.filterNot { it is Next.Dose && it.medicineId == medicineId && it.time == time }
        val rings = s.rings.map {
            if (it.k == "meds" && had) {
                val v = min(it.t, it.v + 1)
                it.copy(v = v, p = if (it.t > 0) v.toDouble() / it.t else 1.0)
            } else it
        }
        return rebuild(s.copy(next = next, arc = if (had) s.arc + Dot(s.now, "meds") else s.arc), rings)
    }

    fun groceryTicked(s: Summary, id: String): Summary {
        val list = s.groceries ?: return s
        val rest = list.filterNot { it.id == id }
        return s.copy(groceries = rest, groceryOpen = max(0, (s.groceryOpen ?: list.size) - (list.size - rest.size)))
    }

    fun groceryAdded(s: Summary, id: String, name: String): Summary {
        val list = s.groceries ?: emptyList()
        if (list.any { it.id == id }) return s
        return s.copy(groceries = list + Grocery(id, name, null), groceryOpen = (s.groceryOpen ?: list.size) + 1)
    }

    /** Workout Done / Skipped; the same status again clears it, like the app's buttons. */
    fun classStatus(s: Summary, classId: String, status: String?): Summary =
        s.copy(fitness = s.fitness?.map { if (it.id == classId) it.copy(status = status) else it })

    /** Tick a goal step: it leaves the "next" list and the overall climb nudges up. The server's reply brings the true next step. */
    fun stepDone(s: Summary, id: String): Summary {
        val g = s.goals ?: return s
        if (g.next.none { it.id == id }) return s
        return s.copy(goals = g.copy(next = g.next.filterNot { it.id == id }))
    }

    fun taskDone(s: Summary, id: String, done: Boolean): Summary {
        // Ticked from Next up: it leaves the list straight away.
        val next = if (done) s.next.filterNot { it is Next.Task && it.id == id } else s.next
        val p = s.plan ?: return s.copy(next = next)
        val tasks = p.tasks.map { if (it.id == id) it.copy(done = done) else it }
        return s.copy(next = next, plan = p.copy(tasks = tasks, done = tasks.count { it.done }))
    }

    fun choreDone(s: Summary, id: String): Summary {
        val c = s.chores ?: return s
        val chore = c.due.firstOrNull { it.id == id } ?: return s
        return s.copy(chores = c.copy(due = c.due.filterNot { it.id == id }, weekYou = c.weekYou + chore.points))
    }
}
