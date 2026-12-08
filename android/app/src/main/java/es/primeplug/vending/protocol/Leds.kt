package es.primeplug.vending.protocol

import es.primeplug.vending.data.LightsConfig

/**
 * Tira LED con controlador TongLai ("JJLED Strip Controller"), 9600 8N1.
 * Codigos sacados de la app del fabricante com.tonglai.lighttest:
 * un byte por color o efecto, D0 xx CC para el brillo y F0 1E para parar efectos.
 */
object Leds {
    val MODES: Map<String, ByteArray> = mapOf(
        "arcoiris" to bytes(0x4B),
        "multicolor" to bytes(0x3C),
        "flujo1" to bytes(0x78),
        "flujo2" to bytes(0x69),
        "marquesina1a" to bytes(0x78, 0x0F),
        "marquesina1b" to bytes(0x0F, 0x78),
        "marquesina2a" to bytes(0x69, 0x0F),
        "marquesina2b" to bytes(0x0F, 0x69),
        "rojo" to bytes(0xD2),
        "verde" to bytes(0xC3),
        "azul" to bytes(0xB4),
        "hielo" to bytes(0x96),
        "blanco" to bytes(0xE1),
        "amarillo" to bytes(0x87),
        "rosa" to bytes(0xA5)
    )
    val STOP_EFFECTS = bytes(0xF0, 0x1E)

    fun brightness(percent: Int): ByteArray {
        val v = (percent.coerceIn(0, 100) * 255 + 50) / 100
        return bytes(0xD0, v, 0xCC)
    }

    /** Apagar: parar efectos y brillo a 0. */
    val OFF: ByteArray = STOP_EFFECTS + brightness(0)

    /** Encender con un modo: parar el efecto anterior, brillo y despues el color o efecto. */
    fun on(mode: String, brightnessPct: Int): ByteArray =
        STOP_EFFECTS + brightness(brightnessPct) + (MODES[mode] ?: MODES.getValue("arcoiris"))

    /** Bytes que hay que mandar para dejar las luces como dice la web a esta hora (minutos desde medianoche). */
    fun command(c: LightsConfig, minuteOfDay: Int): ByteArray =
        if (shouldBeOn(c, minuteOfDay) && c.brightness > 0) on(c.mode, c.brightness) else OFF

    /** Igual que lightsOnAt() de la web. */
    fun shouldBeOn(c: LightsConfig, minuteOfDay: Int): Boolean {
        if (!c.on) return false
        if (!c.schedule) return true
        val from = minutes(c.offFrom) ?: return true
        val to = minutes(c.offTo) ?: return true
        if (from == to) return true
        val inOff = if (from < to) minuteOfDay in from until to else minuteOfDay >= from || minuteOfDay < to
        return !inOff
    }

    fun minutes(hhmm: String): Int? {
        val m = Regex("^(\\d{1,2}):(\\d{2})$").find(hhmm.trim()) ?: return null
        val h = m.groupValues[1].toInt()
        val mi = m.groupValues[2].toInt()
        return if (h in 0..23 && mi in 0..59) h * 60 + mi else null
    }

    private fun bytes(vararg v: Int) = ByteArray(v.size) { v[it].toByte() }
}
