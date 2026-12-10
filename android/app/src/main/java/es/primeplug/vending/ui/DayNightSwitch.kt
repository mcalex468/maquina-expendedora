package es.primeplug.vending.ui

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.view.View
import android.view.animation.DecelerateInterpolator

/**
 * Interruptor dia/noche con paisaje (como el que nos gusto):
 * - Noche: cielo morado, estrellas, luna y montanas oscuras; bola blanca a la izquierda.
 * - Dia: cielo verde agua, sol, montanas y pinos; bola a la derecha.
 * Borde hundido suave (estilo "neumorphism").
 */
class DayNightSwitch(ctx: Context, night: Boolean) : View(ctx) {
    private var t = if (night) 1f else 0f // 0 = dia, 1 = noche
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()
    private val path = Path()

    init {
        isClickable = true
        contentDescription = if (night) "Cambiar a modo día" else "Cambiar a modo noche"
        setLayerType(LAYER_TYPE_SOFTWARE, null) // para la sombra de la bola
    }

    fun animateTo(toNight: Boolean, end: () -> Unit) {
        ValueAnimator.ofFloat(t, if (toNight) 1f else 0f).apply {
            duration = 380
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

    private fun lerp(a: Int, b: Int, f: Float) = Color.argb(
        255,
        (Color.red(a) + (Color.red(b) - Color.red(a)) * f).toInt(),
        (Color.green(a) + (Color.green(b) - Color.green(a)) * f).toInt(),
        (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * f).toInt()
    )

    private fun alpha(c: Int, a: Float) = Color.argb((255 * a.coerceIn(0f, 1f)).toInt(), Color.red(c), Color.green(c), Color.blue(c))

    override fun onDraw(c: Canvas) {
        val w = width.toFloat()
        val h = height.toFloat()
        val r = h / 2
        rect.set(0f, 0f, w, h)
        path.reset()
        path.addRoundRect(rect, r, r, Path.Direction.CW)
        c.save()
        c.clipPath(path)

        // cielo
        val top = lerp(Color.parseColor("#B9F3E4"), Color.parseColor("#4B3BB5"), t)
        val bottom = lerp(Color.parseColor("#6FCFBF"), Color.parseColor("#20185A"), t)
        p.shader = LinearGradient(0f, 0f, w, h, top, bottom, Shader.TileMode.CLAMP)
        p.style = Paint.Style.FILL
        c.drawRect(rect, p)
        p.shader = null

        // sol (dia) arriba a la izquierda-centro
        p.color = alpha(Color.parseColor("#FFD54A"), 1 - t)
        c.drawCircle(w * 0.36f, h * 0.36f, h * 0.13f, p)
        // estrellas (noche)
        p.color = alpha(Color.WHITE, t)
        for ((fx, fy, s) in listOf(Triple(0.55f, 0.22f, 0.03f), Triple(0.68f, 0.40f, 0.022f), Triple(0.82f, 0.18f, 0.028f), Triple(0.9f, 0.45f, 0.02f), Triple(0.62f, 0.12f, 0.018f))) {
            c.drawCircle(w * fx, h * fy, h * s, p)
        }
        // luna creciente (noche) arriba a la derecha
        p.color = alpha(Color.parseColor("#F4F1FF"), t)
        c.drawCircle(w * 0.76f, h * 0.30f, h * 0.12f, p)
        p.color = alpha(lerp(top, bottom, 0.3f), t)
        c.drawCircle(w * 0.79f, h * 0.26f, h * 0.10f, p)

        // montanas de fondo
        p.color = lerp(Color.parseColor("#8ED9C6"), Color.parseColor("#3A2E8F"), t)
        path.reset()
        path.moveTo(0f, h * 0.78f)
        path.lineTo(w * 0.22f, h * 0.48f)
        path.lineTo(w * 0.42f, h * 0.74f)
        path.lineTo(w * 0.62f, h * 0.42f)
        path.lineTo(w * 0.86f, h * 0.70f)
        path.lineTo(w, h * 0.55f)
        path.lineTo(w, h)
        path.lineTo(0f, h)
        path.close()
        c.drawPath(path, p)
        // montanas delante
        p.color = lerp(Color.parseColor("#3FA88E"), Color.parseColor("#251C6B"), t)
        path.reset()
        path.moveTo(0f, h * 0.9f)
        path.lineTo(w * 0.3f, h * 0.66f)
        path.lineTo(w * 0.55f, h * 0.88f)
        path.lineTo(w * 0.78f, h * 0.70f)
        path.lineTo(w, h * 0.86f)
        path.lineTo(w, h)
        path.lineTo(0f, h)
        path.close()
        c.drawPath(path, p)
        // pinos (dia)
        p.color = alpha(Color.parseColor("#1F7A63"), 1 - t)
        for ((fx, sz) in listOf(0.12f to 0.20f, 0.20f to 0.26f, 0.46f to 0.18f, 0.70f to 0.24f, 0.92f to 0.2f)) {
            val x = w * fx
            val base = h * 0.98f
            path.reset()
            path.moveTo(x, base - h * sz * 1.6f)
            path.lineTo(x + h * sz * 0.45f, base)
            path.lineTo(x - h * sz * 0.45f, base)
            path.close()
            c.drawPath(path, p)
        }
        c.restore()

        // borde hundido suave
        p.style = Paint.Style.STROKE
        p.strokeWidth = h * 0.06f
        p.color = Color.argb(70, 0, 0, 0)
        rect.set(p.strokeWidth / 2, p.strokeWidth / 2, w - p.strokeWidth / 2, h - p.strokeWidth / 2)
        c.drawRoundRect(rect, r, r, p)
        p.style = Paint.Style.FILL

        // bola: a la derecha de dia, a la izquierda de noche
        val pad = h * 0.1f
        val br = r - pad
        val cx = (w - pad - br) - (w - 2 * (pad + br)) * t
        p.color = Color.WHITE
        p.setShadowLayer(h * 0.08f, 0f, h * 0.03f, Color.argb(90, 0, 0, 0))
        c.drawCircle(cx, h / 2, br, p)
        p.clearShadowLayer()
    }
}
