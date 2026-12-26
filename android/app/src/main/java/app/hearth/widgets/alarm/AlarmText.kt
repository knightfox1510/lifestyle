package app.hearth.widgets.alarm

/** The alarm screen's words in the Daybeat language (en, hi, mr). `{n}`-style holes are filled from [vars]. */
object AlarmText {
    private val hi = mapOf(
        "MEDICINE" to "दवा", "SUPPLEMENTS" to "सप्लीमेंट", "MEDICINES & SUPPLEMENTS" to "दवा और सप्लीमेंट", "DOSE CHANGE" to "खुराक बदलाव",
        "FASTING" to "उपवास", "PLANNED TEST" to "जाँच", "CLASS" to "क्लास", "WAKE UP" to "उठने का समय", "FAMILY" to "परिवार",
        "Taken" to "ले ली", "Taken · {n} of {total}" to "ले ली · {total} में से {n}", "Snooze" to "थोड़ी देर बाद", "Skip today" to "आज छोड़ें", "OK" to "ठीक है",
        "Cancel" to "रद्द करें", "Ring again in" to "फिर से बजे", "{n} min" to "{n} मिनट",
        "Due {time} · {n} min late" to "{time} पर था · {n} मिनट देर", "Medicines" to "दवाएँ", "Supplements" to "सप्लीमेंट",
        "Tap one to leave it out" to "किसी को छोड़ने के लिए उस पर टैप करें",
        "1 medicine" to "1 दवा", "{n} medicines" to "{n} दवाएँ", "1 supplement" to "1 सप्लीमेंट", "{n} supplements" to "{n} सप्लीमेंट",
        "Only {n} left · reorder soon" to "केवल {n} बचे · जल्द मँगाएँ", "None left in stock · reorder" to "स्टॉक ख़त्म · मँगाएँ",
        "Rings even on silent. A volume key quietens it." to "साइलेंट पर भी बजता है। वॉल्यूम बटन से शांत करें।",
    )
    private val mr = mapOf(
        "MEDICINE" to "औषध", "SUPPLEMENTS" to "सप्लिमेंट", "MEDICINES & SUPPLEMENTS" to "औषधे आणि सप्लिमेंट", "DOSE CHANGE" to "डोस बदल",
        "FASTING" to "उपवास", "PLANNED TEST" to "तपासणी", "CLASS" to "क्लास", "WAKE UP" to "उठायची वेळ", "FAMILY" to "कुटुंब",
        "Taken" to "घेतले", "Taken · {n} of {total}" to "घेतले · {total} पैकी {n}", "Snooze" to "थोड्या वेळाने", "Skip today" to "आज वगळा", "OK" to "ठीक आहे",
        "Cancel" to "रद्द करा", "Ring again in" to "पुन्हा वाजवा", "{n} min" to "{n} मिनिटे",
        "Due {time} · {n} min late" to "{time} ला होते · {n} मिनिटे उशीर", "Medicines" to "औषधे", "Supplements" to "सप्लिमेंट",
        "Tap one to leave it out" to "वगळायचे असल्यास त्यावर टॅप करा",
        "1 medicine" to "1 औषध", "{n} medicines" to "{n} औषधे", "1 supplement" to "1 सप्लिमेंट", "{n} supplements" to "{n} सप्लिमेंट",
        "Only {n} left · reorder soon" to "फक्त {n} उरले · लवकर मागवा", "None left in stock · reorder" to "स्टॉक संपला · मागवा",
        "Rings even on silent. A volume key quietens it." to "सायलेंटवरही वाजते. व्हॉल्यूम बटणाने शांत करा.",
    )

    fun t(lang: String, text: String, vararg vars: Pair<String, Any>): String {
        var out = (when (lang) { "hi" -> hi; "mr" -> mr; else -> null })?.get(text) ?: text
        for ((k, v) in vars) out = out.replace("{$k}", v.toString())
        return out
    }

    /** "1 medicine + 2 supplements": each part singular or plural. */
    fun mixTitle(lang: String, meds: Int, supps: Int): String =
        listOf(if (meds == 1) t(lang, "1 medicine") else t(lang, "{n} medicines", "n" to meds), if (supps == 1) t(lang, "1 supplement") else t(lang, "{n} supplements", "n" to supps)).joinToString(" + ")

    /** Minutes the alarm is late by, shown when it's two minutes or more (snoozed, or rung again). */
    fun lateMinutes(at: Long, now: Long): Int? = ((now - at) / 60_000L).toInt().takeIf { at > 0 && it >= 2 }
}
