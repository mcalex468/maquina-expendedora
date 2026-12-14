package es.primeplug.vending.core

import es.primeplug.vending.protocol.Mdb
import es.primeplug.vending.protocol.MdbEvent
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
    private val payTimeoutMs: Long = 60_000,
    /** Cobro por producto (multi-vend): cada producto se cobra al caer; si no cae, no se cobra. */
    private val multiVend: Boolean = false,
    /** Espera de la aprobacion de los productos 2, 3... (sin volver a pasar la tarjeta). */
    private val nextVendTimeoutMs: Long = 15_000,
    /** Tiempo extra desde que se lee la tarjeta hasta que el banco responde. */
    private val authExtraMs: Long = 45_000
) {
    val cancelRequested = AtomicBoolean(false)
    /** Fase y progreso (producto actual, total). */
    var onStage: ((SaleStage, Int, Int) -> Unit)? = null

    fun run(lines: List<OrderLine>, total: Double): OrderOutcome {
        require(lines.isNotEmpty())
        if (multiVend && lines.size > 1) return runMulti(lines)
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
        val ev = waitPayment(payTimeoutMs, lines.size)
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

    /**
     * Multi-vend: un solo toque de tarjeta y un cobro POR PRODUCTO.
     * pedir producto 1 -> aprobado -> dispensar -> 1302 (cayo, se cobra) o 1303 (no cayo, no se cobra)
     * -> pedir producto 2 en la misma sesion (el lector lo aprueba sin tarjeta) -> ... -> fin de sesion.
     * Si el lector no aprueba un producto siguiente (no admite multi-vend), ese y los demas no se dan ni se cobran.
     */
    private fun runMulti(input: List<OrderLine>): OrderOutcome {
        // primero los de precio > 0 (un cobro de 0 lo pueden rechazar)
        val lines = input.sortedByDescending { it.price }
        log.log("VENTA", "Pedido de ${lines.size} productos con cobro por producto (multi-vend)")
        val res = arrayOfNulls<SaleResult>(lines.size)
        val empty = BooleanArray(lines.size)
        mdb.events.clear()
        onStage?.invoke(SaleStage.WAITING_PAYMENT, 0, lines.size)
        var paidAny = false
        for ((i, l) in lines.withIndex()) {
            val units = Mdb.eurosToUnits(l.price, mdb.scale, mdb.decimals)
            if (units > 0) {
                mdb.events.clear()
                if (!mdb.sendHex(Mdb.vendRequest(units, l.lane))) {
                    log.log("VENTA", "Nayax no disponible.")
                    for (j in i until lines.size) res[j] = if (paidAny) SaleResult.DISPENSE_FAILED else SaleResult.UNAVAILABLE
                    break
                }
                val first = !paidAny
                val ev = waitFor(mdb.events, if (first) payTimeoutMs else nextVendTimeoutMs, first) {
                    it.event in setOf("05", "06", "04", "07", "08")
                }
                if (ev == null || ev.event != "05") {
                    if (ev == null) mdb.sendHex(Mdb.CMD.getValue("vend_cancel"))
                    val r = when {
                        !first -> SaleResult.DISPENSE_FAILED // no aprobo el siguiente: no se da ni se cobra
                        ev == null && cancelRequested.get() -> SaleResult.CANCELLED
                        ev == null -> SaleResult.PAY_TIMEOUT
                        else -> SaleResult.DENIED
                    }
                    log.log("VENTA", if (first) "Pago no aprobado ($r)." else "El lector no aprobó el producto ${i + 1} (¿multi-vend desactivado en Nayax?). No se entrega ni se cobra.")
                    for (j in i until lines.size) res[j] = r
                    break
                }
                paidAny = true
            }
            onStage?.invoke(SaleStage.DISPENSING, i + 1, lines.size)
            val tray = Motor.laneToTray(l.lane)
            motor.events.clear()
            val sent = motor.send(Motor.buildDeliver(tray, motorTimeoutS))
            val m = if (sent) waitFor(motor.events, (motorTimeoutS + 5) * 1000L, false) {
                it.isDeliverResult && (it.tray == null || it.tray == tray)
            } else null
            val ok = m != null && m.symbol == Motor.SYM_OK && (m.drop == 1 || !requireDrop)
            empty[i] = !ok && m != null && m.symbol == Motor.SYM_OK && m.drop == 0
            if (units > 0) mdb.sendHex(if (ok) Mdb.vendSuccess(l.lane) else Mdb.vendFailure(l.lane))
            res[i] = if (ok) SaleResult.OK else SaleResult.DISPENSE_FAILED
            log.log("VENTA", "Carril ${l.lane}: " + if (ok) "entregado y cobrado" else "no cayó, NO se cobra")
            if (!sent) {
                for (j in i + 1 until lines.size) res[j] = SaleResult.DISPENSE_FAILED
                break
            }
            sleepQuiet(400)
        }
        sleepQuiet(300)
        mdb.sendHex(Mdb.CMD.getValue("session_complete"))
        val out = lines.mapIndexed { i, l -> LineResult(l, res[i] ?: SaleResult.DISPENSE_FAILED, empty[i]) }
        val global = when {
            out.any { it.result == SaleResult.OK } -> SaleResult.OK
            out.all { it.result == SaleResult.DISPENSE_FAILED } -> SaleResult.DISPENSE_FAILED
            else -> out.first().result
        }
        return OrderOutcome(global, out)
    }

    private fun sleepQuiet(ms: Long) {
        try { Thread.sleep(ms) } catch (e: InterruptedException) { }
    }

    /**
     * Espera la respuesta del pago. Cuando el lector avisa de que ha leido la tarjeta (inicio de sesion),
     * se da mas tiempo: la autorizacion con el banco puede tardar ("Transfiriendo...") y no hay que cortarla.
     */
    private fun waitPayment(timeoutMs: Long, n: Int): MdbEvent? {
        var end = System.currentTimeMillis() + timeoutMs
        var processing = false
        while (System.currentTimeMillis() < end) {
            if (!processing && cancelRequested.get()) return null
            val e = mdb.events.poll(200, TimeUnit.MILLISECONDS) ?: continue
            if (e.event in setOf("05", "06", "04", "07", "08")) return e
            if (e.event == "03" || e.event == "02" || e.event == "09") {
                if (!processing) {
                    processing = true
                    log.log("VENTA", "Tarjeta leída, autorizando con el banco… (se espera hasta $authExtraMs ms más)")
                    onStage?.invoke(SaleStage.PROCESSING, 0, n)
                }
                end = maxOf(end, System.currentTimeMillis() + authExtraMs)
            }
        }
        return null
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
