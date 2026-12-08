package es.primeplug.vending.core

import es.primeplug.vending.protocol.MdbEvent
import es.primeplug.vending.protocol.MotorFrame
import java.util.concurrent.BlockingQueue

fun interface Logger {
    fun log(tag: String, msg: String)
}

/** Lo que la venta necesita de la placa de motores (real o simulada en los tests). */
interface MotorPort {
    /** Solo resultados de dispensado (los heartbeats no se encolan). */
    val events: BlockingQueue<MotorFrame>
    fun send(data: ByteArray): Boolean
}

/** Lo que la venta necesita del lector Nayax (real o simulado en los tests). */
interface MdbPort {
    val events: BlockingQueue<MdbEvent>
    val scale: Int
    val decimals: Int
    fun sendHex(hex: String): Boolean
}
