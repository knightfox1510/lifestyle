package app.hearth.widgets.widget

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.Action
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.height
import androidx.glance.layout.size
import androidx.glance.semantics.contentDescription
import androidx.glance.semantics.semantics
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import app.hearth.widgets.MainActivity
import app.hearth.widgets.data.Store

/** Daybeat's "Quiet" palette (light) and its dark tokens, switched by the phone's theme. */
object Pal {
    private fun cp(day: Long, night: Long) = ColorProvider(day = Color(day), night = Color(night))
    val surface = cp(0xFFFFFFFF, 0xFF1D2A26)
    val surface2 = cp(0xFFF3F3F1, 0xFF2A3833)
    val fg = cp(0xFF0D0D0C, 0xFFF2F1EE)
    val muted = cp(0xFF6E6D68, 0xFFA9B3AE)
    val accent = cp(0xFF1F7A63, 0xFF5FC4A5)
    val onAccent = cp(0xFFFFFFFF, 0xFF06140F)
    val accentSoft = cp(0xFFEAF3EF, 0xFF2C4A40)
    val water = cp(0xFF2A78D6, 0xFF5A9EF0)
    val waterSoft = cp(0xFFE4ECF6, 0xFF2A3A49)
    val onWater = cp(0xFFFFFFFF, 0xFF07213F)
    val food = cp(0xFFEB6834, 0xFFF08A5B)
    val foodSoft = cp(0xFFF6E3D8, 0xFF43302A)
    val meds = cp(0xFF1BAF7A, 0xFF3CC592)
    val danger = cp(0xFFB4412F, 0xFFEC8A77)
    val track = cp(0xFFB9B8B2, 0xFF55625D)
    fun of(c: Long) = ColorProvider(Color(c))
}

/** Ring colours that read on both light and dark surfaces. */
object RingColor {
    const val WATER = 0xFF3987E5.toInt()
    const val FOOD = 0xFFE0703E.toInt()
    const val MEDS = 0xFF19A878.toInt()
    const val CHECK = 0xFFD99A00.toInt()
    const val TRACK = 0x40808080
    fun of(kind: String) = when (kind) { "water" -> WATER; "food" -> FOOD; "meds" -> MEDS; else -> CHECK }
}

/** A progress ring drawn to a bitmap (Glance has no canvas). */
fun ringBitmap(ctx: Context, p: Double, color: Int, sizeDp: Int, strokeDp: Float = 5f): Bitmap {
    val d = ctx.resources.displayMetrics.density
    val px = (sizeDp * d).toInt().coerceAtLeast(8)
    val stroke = strokeDp * d
    val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
    val c = Canvas(bmp)
    val r = RectF(stroke / 2, stroke / 2, px - stroke / 2, px - stroke / 2)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = stroke; strokeCap = Paint.Cap.ROUND }
    paint.color = RingColor.TRACK
    c.drawArc(r, 0f, 360f, false, paint)
    if (p > 0.0) {
        paint.color = color
        c.drawArc(r, -90f, (360f * p.coerceIn(0.0, 1.0)).toFloat().coerceAtLeast(1f), false, paint)
    }
    return bmp
}

@Composable
fun Ring(ctx: Context, p: Double, color: Int, size: Dp, strokeDp: Float = 5f, description: String) {
    Image(
        provider = ImageProvider(ringBitmap(ctx, p, color, size.value.toInt(), strokeDp)),
        contentDescription = description,
        modifier = GlanceModifier.size(size),
    )
}

/** A tappable pill. 40 dp tall keeps it easy to hit with a thumb. */
@Composable
fun Pill(text: String, bg: ColorProvider, fg: ColorProvider, onClick: Action, modifier: GlanceModifier = GlanceModifier, height: Dp = 40.dp) {
    Box(
        modifier = modifier.height(height).background(bg).cornerRadius(height / 2).clickable(onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = TextStyle(color = fg, fontSize = 14.sp, fontWeight = FontWeight.Medium), maxLines = 1)
    }
}

@Composable
fun IconButton(res: Int, label: String, bg: ColorProvider, tint: ColorProvider, onClick: Action, modifier: GlanceModifier = GlanceModifier, size: Dp = 48.dp) {
    Box(
        modifier = modifier.size(size).background(bg).cornerRadius(size / 2).clickable(onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Image(
            provider = ImageProvider(res),
            contentDescription = label,
            modifier = GlanceModifier.size(24.dp),
            colorFilter = androidx.glance.ColorFilter.tint(tint),
        )
    }
}

/** Opens a Daybeat page inside the app (full-screen), not in a browser tab. */
fun hearthUrl(ctx: Context, path: String = "/"): Intent =
    Intent(ctx, app.hearth.widgets.HearthActivity::class.java)
        .putExtra(app.hearth.widgets.HearthActivity.EXTRA_PATH, path)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)

fun openHearth(ctx: Context, path: String = "/"): Action = actionStartActivity(hearthUrl(ctx, path))

fun openSetup(ctx: Context): Action = actionStartActivity(Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

@Composable
fun StateMessage(ctx: Context, repair: Boolean, paired: Boolean) {
    Column(
        modifier = GlanceModifier.clickable(openSetup(ctx)).then(GlanceModifier),
        verticalAlignment = Alignment.CenterVertically,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            if (!paired) "Pair Daybeat widgets" else if (repair) "Pair again" else "Loading…",
            style = TextStyle(color = Pal.fg, fontSize = 15.sp, fontWeight = FontWeight.Bold),
        )
        Text(
            if (!paired) "Tap to set up" else if (repair) "This phone was removed. Tap to fix." else "Getting your day",
            style = TextStyle(color = Pal.muted, fontSize = 12.sp),
        )
    }
}
