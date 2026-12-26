package app.hearth.widgets.alarm

import android.content.Context
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

/**
 * The alarm screen's sound: the alarm tone on a loop (alarm volume, so it rings on silent) with vibration, paused
 * now and then to say what it's for in the app's language. Stops after [maxMillis] or when told.
 */
class AlarmSound(private val ctx: Context, private val speak: String?, private val lang: String, private val maxMillis: Long = 3 * 60_000L) {
    private val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    private val handler = Handler(Looper.getMainLooper())
    private var tone: Ringtone? = null
    private var tts: TextToSpeech? = null
    private var stopped = false

    fun start() {
        tone = RingtoneManager.getRingtone(ctx, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM))?.apply { audioAttributes = attrs; isLooping = true; play() }
        ctx.getSystemService(VibratorManager::class.java)?.defaultVibrator?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 600, 400, 600, 1400), 0))
        if (!speak.isNullOrBlank()) {
            tts = TextToSpeech(ctx) { status ->
                if (status != TextToSpeech.SUCCESS || stopped) return@TextToSpeech
                val t = tts ?: return@TextToSpeech
                val want = Locale(lang, "IN")
                t.language = if (t.isLanguageAvailable(want) >= TextToSpeech.LANG_AVAILABLE) want else Locale("en", "IN")
                t.setAudioAttributes(attrs)
                t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onDone(id: String?) { handler.post { if (!stopped) tone?.play(); handler.postDelayed({ say() }, 30_000) } }
                    @Deprecated("Deprecated in Java") override fun onError(id: String?) { handler.post { if (!stopped) tone?.play() } }
                })
                handler.postDelayed({ say() }, 2_500)
            }
        }
        handler.postDelayed({ stop() }, maxMillis)
    }

    private fun say() {
        if (stopped) return
        tone?.stop()
        tts?.speak(speak, TextToSpeech.QUEUE_FLUSH, Bundle(), "alarm")
    }

    /** Quiet for now (a volume key): sound and voice stop, the screen stays. */
    fun stop() {
        stopped = true
        handler.removeCallbacksAndMessages(null)
        tone?.stop()
        ctx.getSystemService(VibratorManager::class.java)?.defaultVibrator?.cancel()
        tts?.stop()
    }

    fun release() {
        stop()
        tts?.shutdown()
        tts = null
    }
}
