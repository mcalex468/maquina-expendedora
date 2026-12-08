package es.primeplug.vending.ui

import android.app.Activity
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.TextView
import java.util.Locale

object Colors {
    val BG = Color.parseColor("#14102A")
    val CARD = Color.parseColor("#231C45")
    val FG = Color.WHITE
    val MUTED = Color.parseColor("#A9A3C7")
    val ACCENT = Color.parseColor("#B98CFF")
    val BUTTON = Color.parseColor("#7B3FE4")
    val OK = Color.parseColor("#5FE08A")
    val ERR = Color.parseColor("#FF6B6B")
}

private val ES = Locale.forLanguageTag("es-ES")

fun euros(v: Double): String = String.format(ES, "%.2f €", v)

fun Context.dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

fun Context.label(
    s: String,
    sp: Float,
    color: Int,
    bold: Boolean = false,
    center: Boolean = false
): TextView = TextView(this).apply {
    this.text = s
    textSize = sp
    setTextColor(color)
    if (bold) setTypeface(typeface, Typeface.BOLD)
    if (center) gravity = Gravity.CENTER
}

fun Context.rounded(color: Int, radiusDp: Int = 24): GradientDrawable = GradientDrawable().apply {
    setColor(color)
    cornerRadius = dp(radiusDp).toFloat()
}

fun Context.bigButton(s: String, onClick: () -> Unit): Button = Button(this).apply {
    this.text = s
    textSize = 26f
    isAllCaps = false
    setTextColor(Colors.FG)
    background = rounded(Colors.BUTTON, 18)
    setPadding(dp(40), dp(20), dp(40), dp(20))
    setOnClickListener { onClick() }
}

@Suppress("DEPRECATION")
fun Activity.hideSystemUi() {
    window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        or View.SYSTEM_UI_FLAG_FULLSCREEN
        or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
}
