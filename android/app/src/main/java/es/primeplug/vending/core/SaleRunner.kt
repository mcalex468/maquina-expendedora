package es.primeplug.vending.core

import es.primeplug.vending.protocol.Mdb
import es.primeplug.vending.protocol.Motor
import java.util.Locale
import java.util.concurrent.BlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

enum class SaleResult { OK, DENIED, PAY_TIMEOUT, CANCELLED, DISPENSE_FAILED, UNAVAILABLE, REFUND_PENDING }

/** PROCESSING: el lector ha leido la tarjeta y esta autorizando el pago con el banco. */
enum class SaleStage { WAITING_PAYMENT, PROCESSING, DISPENSING }

/** laneLooksEmpty = el motor giro pero el sensor no vio caer nada (carril vacio o atascado). */
data class SaleOutcome(val result: SaleResult, val laneLooksEmpty: Boolean = false)

/**
 * Venta completa, igual que run_sale() de tools/maquina_test.py (probada en la maquina el 8-dic-2026):
 * pedir cobro -> esperar aprobacion -> dispensar -> confirmar (1302) o anular (1303) -> cerrar sesion.
 * Regla de oro: solo se confirma el cobro si la placa dice que el producto ha caido.
 */
class SaleRunner(
    private val motor: MotorPort,
    private val mdb: MdbPort,
    private val log: Logger,
    private val motorTimeoutS: Int = 10,
    private val requireDrop: Boolean = true,
    private val payTimeoutMs: Long = 60_000
) {
    val cancelRequested = AtomicBoolean(false)
    var onStage: ((SaleStage) -> Unit)? = null

    fun run(lane: Int, euros: Double): SaleOutcome {
        val item = lane
        val tray = Motor.laneToTray(lane)
        val units = Mdb.eurosToUnits(euros, mdb.scale, mdb.decimals)
        log.log("VENTA", String.format(Locale.ROOT,
            "Carril %d (bandeja %d), %.2f EUR = %d unidades MDB", lane, tray, euros, units))

        mdb.events.clear()
        onStage?.invoke(SaleStage.WAITING_PAYMENT)
        if (!mdb.sendHex(Mdb.vendRequest(units, item))) {
            log.log("VENTA", "Nayax no disponible. No se cobra nada.")
            return SaleOutcome(SaleResult.UNAVAILABLE)
        }

        val ev = waitFor(mdb.events, payTimeoutMs, checkCancel = true) {
            it.event in setOf("05", "06", "04", "07", "08")
        }
        if (ev == null) {
            val cancelled = cancelRequested.get()
            log.log("VENTA", if (cancelled) "Cancelada por el cliente." else "Sin pago a tiempo. Cancelando.")
            mdb.sendHex(Mdb.CMD.getValue("vend_cancel"))
            return SaleOutcome(if (cancelled) SaleResult.CANCELLED else SaleResult.PAY_TIMEOUT)
        }
        if (ev.event != "05") {
            log.log("VENTA", "Pago NO aprobado (${ev.text}).")
            mdb.sendHex(Mdb.CMD.getValue("session_complete"))
            return SaleOutcome(SaleResult.DENIED)
        }

        log.log("VENTA", "Pago aprobado. Dispensando...")
        onStage?.invoke(SaleStage.DISPENSING)
        motor.events.clear()
        val sent = motor.send(Motor.buildDeliver(tray, motorTimeoutS))
        val res = if (sent) {
            waitFor(motor.events, (motorTimeoutS + 5) * 1000L, checkCancel = false) {
                it.isDeliverResult && (it.tray == null || it.tray == tray)
            }
        } else null

        val ok = res != null && res.symbol == Motor.SYM_OK && (res.drop == 1 || !requireDrop)
        val outcome: SaleOutcome
        if (ok) {
            log.log("VENTA", "Producto entregado. Confirmando cobro.")
            mdb.sendHex(Mdb.vendSuccess(item))
            outcome = SaleOutcome(SaleResult.OK)
        } else {
            val reason = when {
                !sent -> "placa de motores desconectada"
                res == null -> "sin respuesta de la placa"
                else -> res.describe()
            }
            log.log("VENTA", "Fallo al dispensar ($reason). Anulando cobro.")
            mdb.sendHex(Mdb.vendFailure(item))
            val empty = res != null && res.symbol == Motor.SYM_OK && res.drop == 0
            outcome = SaleOutcome(SaleResult.DISPENSE_FAILED, laneLooksEmpty = empty)
        }
        Thread.sleep(500)
        mdb.sendHex(Mdb.CMD.getValue("session_complete"))
        return outcome
    }

    private fun <T> waitFor(
        q: BlockingQueue<T>,
        timeoutMs: Long,
        checkCancel: Boolean,
        predicate: (T) -> Boolean
    ): T? {
        val end = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < end) {
            if (checkCancel && cancelRequested.get()) return null
            val e = q.poll(200, TimeUnit.MILLISECONDS) ?: continue
            if (predicate(e)) return e
        }
        return null
    }
}
