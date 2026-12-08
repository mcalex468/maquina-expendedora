package es.primeplug.vending.protocol

import java.io.ByteArrayOutputStream
import java.util.Locale

fun ByteArray.toHex(): String =
    joinToString(" ") { String.format(Locale.ROOT, "%02X", it.toInt() and 0xFF) }

/** Protocolo de la placa de motores (9600 8N1, tramas AA ... BB). Ver docs/hardware.md */
object Motor {
    const val HEAD = 0xAA
    const val TAIL = 0xBB
    const val TYPE_DELIVER = 0x01
    const val TYPE_RELAY = 0x02
    const val TYPE_HEARTBEAT = 0x03
    const val SYM_RECEIVED = 0x00
    const val SYM_CMD = 0x01
    const val SYM_OK = 0x02
    const val SYM_ERR = 0x03

    /** Carril visible (101..510) -> bandeja interna. Confirmado: 203 -> 13, 403 -> 33. */
    fun laneToTray(lane: Int): Int {
        val row = lane / 100
        val col = lane % 100
        require(row in 1..10 && col in 1..10) { "Carril fuera de rango: $lane" }
        return (row - 1) * 10 + col
    }

    fun buildDeliver(tray: Int, timeoutS: Int = 10): ByteArray {
        require(tray in 1..100) { "Bandeja fuera de rango: $tray" }
        return bytesOf(HEAD, 0x06, TYPE_DELIVER, SYM_CMD, tray, timeoutS and 0xFF, TAIL)
    }

    fun heartbeatReply(): ByteArray = bytesOf(HEAD, 0x06, TYPE_HEARTBEAT, SYM_OK, 0x00, TAIL)

    fun parse(f: ByteArray): MotorFrame {
        val u = f.map { it.toInt() and 0xFF }
        val hex = f.toHex()
        if (u.size < 5) return MotorFrame(hex, -1, -1, null, null, null)
        val type = u[2]
        val sym = u[3]
        return when (type) {
            TYPE_DELIVER -> MotorFrame(
                hex, type, sym,
                tray = if (u.size > 5) u[4] else null,
                drop = if (u.size > 6) u[5] else null,
                sensors = null
            )
            TYPE_HEARTBEAT -> MotorFrame(hex, type, sym, null, null, u.subList(4, u.size - 1))
            else -> MotorFrame(hex, type, sym, null, null, null)
        }
    }

    fun bytesOf(vararg v: Int): ByteArray = ByteArray(v.size) { v[it].toByte() }
}

data class MotorFrame(
    val hex: String,
    val type: Int,
    val symbol: Int,
    val tray: Int?,
    val drop: Int?,
    val sensors: List<Int>?
) {
    val isDeliverResult: Boolean
        get() = type == Motor.TYPE_DELIVER && (symbol == Motor.SYM_OK || symbol == Motor.SYM_ERR)

    val isHeartbeatRequest: Boolean
        get() = type == Motor.TYPE_HEARTBEAT && symbol == Motor.SYM_CMD

    fun describe(): String = when (type) {
        Motor.TYPE_DELIVER -> {
            val what = when (symbol) {
                Motor.SYM_RECEIVED -> "dispensar: orden recibida"
                Motor.SYM_OK -> "dispensar: OK"
                Motor.SYM_ERR -> "dispensar: ERROR"
                Motor.SYM_CMD -> "dispensar: eco de la orden"
                else -> "dispensar: ?"
            }
            "$what | bandeja=$tray caida=$drop"
        }
        Motor.TYPE_HEARTBEAT -> "heartbeat | sensores=$sensors"
        Motor.TYPE_RELAY -> "rele"
        else -> "desconocida"
    }
}

/** Separa el flujo de bytes en tramas AA ... BB. */
class MotorFrameParser {
    private val buf = ByteArrayOutputStream()

    fun feed(data: ByteArray): List<ByteArray> {
        val out = ArrayList<ByteArray>()
        for (b in data) {
            val v = b.toInt() and 0xFF
            if (buf.size() == 0) {
                if (v == Motor.HEAD) buf.write(v)
                continue
            }
            buf.write(v)
            if (v == Motor.TAIL && buf.size() >= 5) {
                out.add(buf.toByteArray())
                buf.reset()
            } else if (buf.size() > 40) {
                buf.reset() // basura: reiniciar
            }
        }
        return out
    }
}
