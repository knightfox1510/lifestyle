package app.hearth.widgets.ringer

import android.media.AudioManager

/** The phone's three sound modes, in the order the button goes round them. */
enum class SoundMode(val ringer: Int, val label: String) {
    RING(AudioManager.RINGER_MODE_NORMAL, "Ring"),
    VIBRATE(AudioManager.RINGER_MODE_VIBRATE, "Vibrate"),
    SILENT(AudioManager.RINGER_MODE_SILENT, "Silent");

    fun next(): SoundMode = entries[(ordinal + 1) % entries.size]

    companion object {
        fun of(ringer: Int): SoundMode = entries.firstOrNull { it.ringer == ringer } ?: RING
    }
}
