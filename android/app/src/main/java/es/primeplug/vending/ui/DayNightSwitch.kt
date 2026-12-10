package es.primeplug.vending.ui

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.view.View
import android.view.animation.DecelerateInterpolator

/**
 * Interruptor dia/noche sencillo, basado en "theme-checkbox" de cuzpq (uiverse.io, licencia MIT):
 * - Dia: pastilla gris claro (#efefef) con la bola oscura (#2a2a2a) a la izquierda.
 * - Noche: pastilla oscura con la bola clara a la derecha.
 * El cambio se desliza en 0,4 s.
 */
class DayNightSwitch(ctx: Context, night: Boolean) : View(ctx) {
    private var t = if (night) 1f else 0f // 0 = dia, 1 = noche
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()
    private val light = Color.parseColor("#EFEFEF")
    private val dark = Color.parseColor("#2A2A2A")

    init {
        isClickable = true
        contentDescription = if (night) "Cambiar a modo día" else "Cambiar a modo noche"
    }

    fun animateTo(toNight: Boolean, end: () -> Unit) {
        ValueAnimator.ofFloat(t, if (toNight) 1f else 0f).apply {
            duration = 400
            interpolator = DecelerateInterpolator()
            addUpdateListener {
                t = it.animatedValue as Float
                invalidate()
            }
            addListener(object : AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: Animator) = end()
            })
            start()
        }
    }

    private fun lerp(a: Int, b: Int, f: Float) = Color.rgb(
        (Color.red(a) + (Color.red(b) - Color.red(a)) * f).toInt(),
        (Color.green(a) + (Color.green(b) - Color.green(a)) * f).toInt(),
        (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * f).toInt()
    )

    override fun onDraw(c: Canvas) {
        // proporcion 2:1 centrada en el espacio disponible
        val h = minOf(height.toFloat(), width / 2f)
        val w = h * 2
        val x0 = (width - w) / 2
        val y0 = (height - h) / 2
        val r = h / 2
        p.style = Paint.Style.FILL
        p.color = lerp(light, dark, t)
        rect.set(x0, y0, x0 + w, y0 + h)
        c.drawRoundRect(rect, r, r, p)
        // borde fino para que se vea sobre cualquier fondo
        p.style = Paint.Style.STROKE
        p.strokeWidth = h * 0.03f
        p.color = Color.argb(40, 128, 128, 128)
        c.drawRoundRect(rect, r, r, p)
        // bola
        p.style = Paint.Style.FILL
        val pad = h * 0.14f
        val br = r - pad
        val cx = x0 + pad + br + (w - 2 * (pad + br)) * t
        p.color = lerp(dark, light, t)
        c.drawCircle(cx, y0 + r, br, p)
    }
}
