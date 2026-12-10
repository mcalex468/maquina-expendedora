package es.primeplug.vending.ui

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.view.View
import android.view.animation.DecelerateInterpolator
import es.primeplug.vending.data.Palette
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Interruptor dia/noche dibujado (sin emojis): una pastilla con cielo de dia o de noche
 * y una bola que se desliza; de dia es un sol con rayos, de noche una luna con estrellas.
 */
class DayNightSwitch(ctx: Context, night: Boolean, private val day: Palette, private val nightPal: Palette) : View(ctx) {
    private var t = if (night) 1f else 0f // 0 = dia, 1 = noche
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()
    private val path = Path()

    init {
        isClickable = true
        contentDescription = if (night) "Cambiar a modo día" else "Cambiar a modo noche"
    }

    fun animateTo(toNight: Boolean, end: () -> Unit) {
        ValueAnimator.ofFloat(t, if (toNight) 1f else 0f).apply {
            duration = 320
            interpolator = DecelerateInterpolator()
            addUpdateListener {
                t = it.animatedValue as Float
                invalidate()
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: android.animation.Animator) = end()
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
        val w = width.toFloat()
        val h = height.toFloat()
        val r = h / 2
        // pista: cielo azul claro de dia, azul noche
        p.style = Paint.Style.FILL
        p.color = lerp(Color.parseColor("#8FD3FF"), Color.parseColor("#1C2340"), t)
        rect.set(0f, 0f, w, h)
        c.drawRoundRect(rect, r, r, p)
        // estrellas (aparecen con la noche)
        p.color = Color.WHITE
        p.alpha = (255 * t).toInt()
        for ((fx, fy, s) in listOf(Triple(0.22f, 0.32f, 0.05f), Triple(0.36f, 0.62f, 0.035f), Triple(0.15f, 0.7f, 0.03f), Triple(0.45f, 0.28f, 0.03f))) {
            c.drawCircle(w * fx, h * fy, h * s, p)
        }
        // nubes (se van con la noche)
        p.alpha = (230 * (1 - t)).toInt()
        c.drawCircle(w * 0.70f, h * 0.68f, h * 0.16f, p)
        c.drawCircle(w * 0.80f, h * 0.60f, h * 0.20f, p)
        c.drawCircle(w * 0.90f, h * 0.70f, h * 0.15f, p)
        p.alpha = 255

        // bola
        val pad = h * 0.1f
        val br = r - pad
        val cx = pad + br + (w - 2 * (pad + br)) * t
        val cy = h / 2
        // rayos del sol
        if (t < 1f) {
            p.color = Color.parseColor("#FFB800")
            p.alpha = (255 * (1 - t)).toInt()
            p.strokeWidth = h * 0.05f
            p.strokeCap = Paint.Cap.ROUND
            p.style = Paint.Style.STROKE
            for (i in 0 until 8) {
                val a = Math.PI * 2 * i / 8
                val r1 = br * 0.72f
                val r2 = br * 0.95f
                c.drawLine(cx + (cos(a) * r1).toFloat(), cy + (sin(a) * r1).toFloat(), cx + (cos(a) * r2).toFloat(), cy + (sin(a) * r2).toFloat(), p)
            }
            p.style = Paint.Style.FILL
            p.alpha = 255
        }
        // disco: sol amarillo -> luna blanca
        val discR = br * (0.58f + 0.3f * t)
        p.color = lerp(Color.parseColor("#FFC93C"), Color.parseColor("#F2F2F7"), t)
        c.drawCircle(cx, cy, discR, p)
        // mordisco de la luna
        if (t > 0f) {
            p.color = lerp(Color.parseColor("#8FD3FF"), Color.parseColor("#1C2340"), t)
            p.alpha = (255 * t).toInt()
            c.drawCircle(cx + discR * 0.45f, cy - discR * 0.35f, discR * 0.78f * min(1f, t * 1.2f), p)
            p.alpha = 255
        }
    }
}
