package app.hearth.widgets.alarm

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** The medicine as it looks (the same shapes as the web app), so the right one is easy to pick out. */
@Composable
fun PillDrawing(shape: String, colorHex: String, size: Dp = 72.dp) {
    val c = runCatching { Color(android.graphics.Color.parseColor(colorHex)) }.getOrDefault(Color(0xFFF4F1EA))
    val edge = Color(0x47000000)
    val shine = Color(0x8CFFFFFF)
    val shell = Color(0xFFF4F1EA)
    Canvas(Modifier.size(size)) {
        val u = this.size.minDimension / 32f
        fun o(x: Float, y: Float) = Offset(x * u, y * u)
        fun sz(w: Float, h: Float) = Size(w * u, h * u)
        val line = Stroke(width = 1f * u)
        when (shape) {
            "oval", "softgel" -> {
                drawOval(c, o(4f, 8.5f), sz(24f, 15f)); drawOval(edge, o(4f, 8.5f), sz(24f, 15f), style = line)
                drawOval(shine, o(8f, 11.5f), sz(6f, 2.6f))
            }
            "capsule" -> rotate(-35f) {
                drawRoundRect(shell, o(4f, 11f), sz(24f, 10f), CornerRadius(5f * u))
                drawRoundRect(c, o(16f, 11f), sz(12f, 10f), CornerRadius(5f * u))
                drawRect(c, o(16f, 11f), sz(6f, 10f))
                drawRoundRect(edge, o(4f, 11f), sz(24f, 10f), CornerRadius(5f * u), style = line)
                drawRoundRect(shine, o(7f, 13f), sz(6f, 2f), CornerRadius(1f * u))
            }
            "liquid" -> {
                drawRoundRect(Color(0xFF7B7F86), o(11f, 4f), sz(10f, 4f), CornerRadius(1.5f * u))
                drawRoundRect(shell, o(8f, 9f), sz(16f, 19f), CornerRadius(2f * u))
                drawRoundRect(c, o(8.5f, 17f), sz(15f, 11f), CornerRadius(2f * u))
                drawRoundRect(edge, o(8f, 9f), sz(16f, 19f), CornerRadius(2f * u), style = line)
            }
            "drops" -> {
                val p = Path().apply { moveTo(16f * u, 4f * u); cubicTo(21f * u, 11f * u, 24f * u, 15f * u, 24f * u, 19f * u); cubicTo(24f * u, 29f * u, 8f * u, 29f * u, 8f * u, 19f * u); cubicTo(8f * u, 15f * u, 11f * u, 11f * u, 16f * u, 4f * u); close() }
                drawPath(p, c); drawPath(p, edge, style = line)
                drawOval(shine, o(11f, 15f), sz(4f, 6f))
            }
            "inhaler" -> {
                drawRoundRect(c, o(9f, 4f), sz(9f, 16f), CornerRadius(3f * u))
                drawRoundRect(Color(0xFFD8DADF), o(9f, 18f), sz(14f, 9f), CornerRadius(2f * u))
            }
            "injection" -> rotate(-40f) {
                drawRoundRect(shell, o(9f, 12f), sz(14f, 8f), CornerRadius(1.5f * u))
                drawRect(c, o(10f, 13f), sz(8f, 6f))
                drawLine(Color(0xFF9AA0A6), o(23f, 16f), o(29f, 16f), strokeWidth = 1.6f * u)
                drawLine(Color(0xFF9AA0A6), o(5f, 13f), o(5f, 19f), strokeWidth = 1.6f * u)
            }
            "sachet" -> {
                drawRect(c, o(7f, 6f), sz(18f, 20f)); drawRect(edge, o(7f, 6f), sz(18f, 20f), style = line)
                drawRoundRect(shine, o(11f, 13f), sz(10f, 6f), CornerRadius(1f * u))
            }
            else -> {
                drawCircle(c, 10.5f * u, o(16f, 16f)); drawCircle(edge, 10.5f * u, o(16f, 16f), style = line)
                drawLine(edge.copy(alpha = 0.14f), o(9f, 16f), o(23f, 16f), strokeWidth = 1f * u)
                drawOval(shine, o(9f, 11.2f), sz(6f, 3.2f))
            }
        }
    }
}
