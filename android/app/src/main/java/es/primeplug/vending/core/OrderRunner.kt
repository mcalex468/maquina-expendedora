package es.primeplug.vending.core

import es.primeplug.vending.protocol.Mdb
import es.primeplug.vending.protocol.Motor
import java.util.Locale
import java.util.concurrent.BlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

data class LineResult(val line: OrderLine, val result: SaleResult, val laneEmpty: Boolean)

/** result global: OK (algo entregado), DISPENSE_FAILED (nada entregado, cobro anulado) o fallo de pago. */
data class OrderOutcome(val result: SaleResult, val lines: List<LineResult>) {
    val delivered: Int get() = lines.count { it.result == SaleResult.OK }
    val toRefund: List<LineResult> get() = lines.filter { it.result == SaleResult.REFUND_PENDING }
}

/**
 * Venta de uno o varios productos con UN solo cobro:
 * pedir el total -> aprobado -> dispensar cada carril -> si cayo algo confirmar el cobro (1302),
 * si no cayo nada anularlo (1303). Lo cobrado que no cayo queda como REFUND_PENDING
 * (el lector no permite anular solo una parte: se devuelve desde el portal de Nayax).
 */
class OrderRunner(
    private val motor: MotorPort,
    private val mdb: MdbPort,
    private val log: Logger,
    private val motorTimeoutS: Int = 10,
    private val requireDrop: Boolean = true,
    private val payTimeoutMs: Long = 60_000
) {
    val cancelRequested = AtomicBoolean(false)
    /** Fase y progreso (producto actual, total). */
    var onStage: ((SaleStage, Int, Int) -> Unit)? = null

    fun run(lines: List<OrderLine>, total: Double): OrderOutcome {
        require(lines.isNotEmpty())
        val item = if (lines.size == 1) lines[0].lane else 999
        val units = Mdb.eurosToUnits(total, mdb.scale, mdb.decimals)
        log.log("VENTA", String.format(Locale.ROOT, "Pedido de %d producto(s), %.2f EUR = %d unidades MDB, carriles %s",
            lines.size, total, units, lines.joinToString(",") { it.lane.toString() }))
        val all = { r: SaleResult -> OrderOutcome(r, lines.map { LineResult(it, r, false) }) }

        mdb.events.clear()
        onStage?.invoke(SaleStage.WAITING_PAYMENT, 0, lines.size)
        if (!mdb.sendHex(Mdb.vendRequest(units, item))) {
            log.log("VENTA", "Nayax no disponible. No se cobra nada.")
            return all(SaleResult.UNAVAILABLE)
        }
        val ev = waitFor(mdb.events, payTimeoutMs, true) { it.event in setOf("05", "06", "04", "07", "08") }
        if (ev == null) {
            val cancelled = cancelRequested.get()
            log.log("VENTA", if (cancelled) "Cancelada por el cliente." else "Sin pago a tiempo. Cancelando.")
            mdb.sendHex(Mdb.CMD.getValue("vend_cancel"))
            return all(if (cancelled) SaleResult.CANCELLED else SaleResult.PAY_TIMEOUT)
        }
        if (ev.event != "05") {
            log.log("VENTA", "Pago NO aprobado (${ev.text}).")
            mdb.sendHex(Mdb.CMD.getValue("session_complete"))
            return all(SaleResult.DENIED)
        }

        log.log("VENTA", "Pago aprobado. Dispensando ${lines.size} producto(s)...")
        val dropped = BooleanArray(lines.size)
        val empty = BooleanArray(lines.size)
        for ((i, l) in lines.withIndex()) {
            onStage?.invoke(SaleStage.DISPENSING, i + 1, lines.size)
            val tray = Motor.laneToTray(l.lane)
            motor.events.clear()
            val sent = motor.send(Motor.buildDeliver(tray, motorTimeoutS))
            val res = if (sent) waitFor(motor.events, (motorTimeoutS + 5) * 1000L, false) {
                it.isDeliverResult && (it.tray == null || it.tray == tray)
            } else null
            dropped[i] = res != null && res.symbol == Motor.SYM_OK && (res.drop == 1 || !requireDrop)
            // "carril vacio" solo si NO se dio por entregado (si no se exige el sensor, drop=0 no significa vacio)
            empty[i] = !dropped[i] && res != null && res.symbol == Motor.SYM_OK && res.drop == 0
            log.log("VENTA", "Carril ${l.lane}: " + when {
                dropped[i] -> "entregado"
                !sent -> "placa de motores desconectada"
                res == null -> "sin respuesta de la placa"
                else -> "no cayó (${res.describe()})"
            })
            if (!sent) break // sin placa no tiene sentido seguir
            if (i < lines.lastIndex) sleepQuiet(400)
        }

        val n = dropped.count { it }
        val outcome: OrderOutcome
        if (n == 0) {
            log.log("VENTA", "No se entregó nada. Anulando el cobro.")
            mdb.sendHex(Mdb.vendFailure(item))
            outcome = OrderOutcome(SaleResult.DISPENSE_FAILED, lines.mapIndexed { i, l -> LineResult(l, SaleResult.DISPENSE_FAILED, empty[i]) })
        } else {
            mdb.sendHex(Mdb.vendSuccess(item))
            outcome = OrderOutcome(SaleResult.OK, lines.mapIndexed { i, l ->
                LineResult(l, if (dropped[i]) SaleResult.OK else SaleResult.REFUND_PENDING, empty[i])
            })
            if (n < lines.size) {
                log.log("VENTA", String.format(Locale.ROOT, "Entregados %d de %d. A devolver: %.2f EUR",
                    n, lines.size, outcome.toRefund.sumOf { it.line.price }))
            } else log.log("VENTA", "Todo entregado. Cobro confirmado.")
        }
        sleepQuiet(500)
        mdb.sendHex(Mdb.CMD.getValue("session_complete"))
        return outcome
    }

    private fun sleepQuiet(ms: Long) {
        try { Thread.sleep(ms) } catch (e: InterruptedException) { }
    }

    private fun <T> waitFor(q: BlockingQueue<T>, timeoutMs: Long, checkCancel: Boolean, predicate: (T) -> Boolean): T? {
        val end = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < end) {
            if (checkCancel && cancelRequested.get()) return null
            val e = q.poll(200, TimeUnit.MILLISECONDS) ?: continue
            if (predicate(e)) return e
        }
        return null
    }
}
