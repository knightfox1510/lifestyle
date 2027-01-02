package app.hearth.widgets

import app.hearth.widgets.ringer.SoundMode
import org.junit.Assert.assertEquals
import org.junit.Test

class SoundModeTest {
    @Test fun goesRoundRingVibrateSilent() {
        assertEquals(SoundMode.VIBRATE, SoundMode.RING.next())
        assertEquals(SoundMode.SILENT, SoundMode.VIBRATE.next())
        assertEquals(SoundMode.RING, SoundMode.SILENT.next())
    }

    @Test fun readsThePhonesMode() {
        SoundMode.entries.forEach { assertEquals(it, SoundMode.of(it.ringer)) }
        assertEquals(SoundMode.RING, SoundMode.of(99))
    }
}
