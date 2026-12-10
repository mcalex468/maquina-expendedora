package es.primeplug.vending.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View

/** Boton redondo de la cesta con el numero de productos (dibujado, sin iconos externos). */
class CartButton(
    ctx: Context,
    private val count: Int,
    private val bg: Int,
    private val fg: Int,
    private val badgeBg: Int,
    private val badgeFg: Int
) : View(ctx) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()

    init {
        isClickable = true
        contentDescription = "Ver cesta ($count)"
    }

    override fun onDraw(c: Canvas) {
        val s = minOf(width, height).toFloat()
        val cx = width / 2f
        val cy = height / 2f
        p.style = Paint.Style.FILL
        p.color = bg
        c.drawCircle(cx, cy, s * 0.46f, p)
        // carrito (estilo lucide "shopping-cart")
        val u = s / 24f * 0.62f
        val ox = cx - 12 * u
        val oy = cy - 12 * u
        p.style = Paint.Style.STROKE
        p.strokeWidth = 2f * u
        p.strokeCap = Paint.Cap.ROUND
        p.strokeJoin = Paint.Join.ROUND
        p.color = fg
        path.reset()
        path.moveTo(ox + 2.05f * u, oy + 2.05f * u)
        path.lineTo(ox + 4f * u, oy + 2f * u)
        path.lineTo(ox + 6.66f * u, oy + 14.42f * u)
        path.lineTo(ox + 18.4f * u, oy + 14.42f * u) // base del carro
        path.lineTo(ox + 20.4f * u, oy + 7f * u)
        path.lineTo(ox + 5.12f * u, oy + 7f * u)
        c.drawPath(path, p)
        p.style = Paint.Style.FILL
        c.drawCircle(ox + 8f * u, oy + 20.5f * u, 1.6f * u, p)
        c.drawCircle(ox + 18f * u, oy + 20.5f * u, 1.6f * u, p)
        if (count > 0) {
            val r = s * 0.17f
            val bx = cx + s * 0.30f
            val by = cy - s * 0.30f
            p.color = badgeBg
            c.drawCircle(bx, by, r, p)
            p.color = badgeFg
            p.textSize = r * 1.25f
            p.typeface = Typeface.DEFAULT_BOLD
            p.textAlign = Paint.Align.CENTER
            val t = if (count > 9) "9+" else "$count"
            val fm = p.fontMetrics
            c.drawText(t, bx, by - (fm.ascent + fm.descent) / 2, p)
        }
    }

    @Suppress("unused")
    private val tmp = RectF()
}
