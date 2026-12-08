package es.primeplug.vending.protocol

import java.util.Locale
import kotlin.math.pow
import kotlin.math.roundToInt

/** Protocolo del adaptador MDB-RS232 de Wafer (lector Nayax = cashless 10h). Ver docs/hardware.md */
object Mdb {
    val CMD: Map<String, String> = mapOf(
        "config" to "110003000000",
        "minmax" to "1101FFFF0000",
        "request_id" to "17004E4543303030303030303030303030302020202020204B5245412020200005",
        "always_idle" to "170400000020",
        "enable" to "1401",
        "disable" to "1400",
        "cancel_reading" to "1402",
        "vend_cancel" to "1301",
        "session_complete" to "1304"
    )

    val INIT_SEQUENCE = listOf("config", "minmax", "request_id", "always_idle", "enable")

    fun vendRequest(units: Int, item: Int): String =
        String.format(Locale.ROOT, "1300%04X%04X", units and 0xFFFF, item and 0xFFFF)

    fun vendSuccess(item: Int): String = String.format(Locale.ROOT, "1302%04X", item and 0xFFFF)

    /** 13 03 = VEND FAILURE: el lector anula el cobro. */
    fun vendFailure(item: Int): String = String.format(Locale.ROOT, "1303%04X", item and 0xFFFF)

    private val HEX_CHARS = "0123456789abcdefABCDEF \r\n".toSet()

    /** El adaptador responde en texto ASCII-hex ("30 30 0D 0A" = "00"), a veces en binario. */
    fun normalize(data: ByteArray): String {
        if (data.isNotEmpty() && data.all { (it.toInt() and 0xFF).toChar() in HEX_CHARS }) {
            val txt = String(data, Charsets.US_ASCII)
                .replace(" ", "").replace("\r", "").replace("\n", "")
            if (txt.isNotEmpty() && txt.length % 2 == 0) return txt.uppercase(Locale.ROOT)
        }
        return data.joinToString("") { String.format(Locale.ROOT, "%02X", it.toInt() and 0xFF) }
    }

    private val EVENTS = mapOf(
        "00" to "ACK",
        "01" to "datos de configuracion",
        "02" to "display request",
        "03" to "inicio de sesion (tarjeta detectada)",
        "04" to "el lector pide cancelar la sesion",
        "05" to "VENTA APROBADA",
        "06" to "VENTA DENEGADA",
        "07" to "fin de sesion",
        "08" to "cancelado",
        "09" to "datos de identificacion",
        "0A" to "error del lector",
        "0B" to "comando fuera de secuencia"
    )

    fun hexToBytes(hex: String): ByteArray {
        val h = hex.replace(" ", "")
        require(h.length % 2 == 0) { "HEX impar: $hex" }
        return ByteArray(h.length / 2) { h.substring(it * 2, it * 2 + 2).toInt(16).toByte() }
    }

    /** Mensajes espontaneos del lector llevan delante la direccion 10; las respuestas a comandos no. */
    fun interpret(hex: String): MdbEvent {
        var h = hex
        val source: String
        when {
            h.startsWith("10") && h.length >= 4 -> { source = "lector"; h = h.substring(2) }
            h.startsWith("30") && h.length >= 4 -> return MdbEvent(hex, "billetero", null, "dato de billetero")
            h.startsWith("08") && h.length >= 4 -> return MdbEvent(hex, "monedero", null, "dato de monedero")
            else -> source = "respuesta"
        }
        val code = h.take(2)
        var text = EVENTS[code] ?: "?"
        if (code == "FF") text = "ocupado, reenviar"
        var amount: Int? = null
        var level: Int? = null
        var scale: Int? = null
        var decimals: Int? = null
        try {
            if (code == "05" && h.length >= 6) amount = h.substring(2, 6).toInt(16)
            if (code == "01" && h.length >= 12) {
                level = h.substring(2, 4).toInt(16)
                scale = h.substring(8, 10).toInt(16).let { if (it == 0) 1 else it }
                decimals = h.substring(10, 12).toInt(16)
            }
        } catch (e: NumberFormatException) {
            // mensaje raro: lo dejamos sin datos
        }
        return MdbEvent(hex, source, code, text, amount, level, scale, decimals)
    }

    fun eurosToUnits(euros: Double, scale: Int, decimals: Int): Int =
        (euros * 10.0.pow(decimals) / maxOf(scale, 1)).roundToInt()

    fun unitsToEuros(units: Int, scale: Int, decimals: Int): Double =
        units * maxOf(scale, 1) / 10.0.pow(decimals)
}

data class MdbEvent(
    val hex: String,
    val source: String,
    val event: String?,
    val text: String,
    val amountUnits: Int? = null,
    val level: Int? = null,
    val scale: Int? = null,
    val decimals: Int? = null
)
