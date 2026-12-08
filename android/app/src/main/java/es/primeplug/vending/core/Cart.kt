package es.primeplug.vending.core

import es.primeplug.vending.data.COffer
import es.primeplug.vending.data.Catalog
import kotlin.math.roundToLong

/** Una linea a dispensar: un producto de un carril con su parte del precio. */
data class OrderLine(
    val lane: Int,
    val productId: Int,
    val name: String,
    val price: Double,
    val adultOnly: Boolean,
    val offerId: Int? = null
)

data class CartPrice(
    val total: Double,
    val regular: Double,
    /** Ofertas aplicadas automaticamente: oferta -> veces. */
    val applied: Map<COffer, Int>
) {
    val savings: Double get() = round2(regular - total)
}

fun round2(v: Double): Double = (v * 100).roundToLong() / 100.0

/**
 * Precio de la cesta. Si hay ofertas "aplicar en la cesta" cuyos productos estan en la cesta,
 * se aplican (primero las que mas ahorran) tantas veces como quepan.
 */
fun priceCart(cart: Map<Int, Int>, unitPrice: (Int) -> Double, offers: List<COffer>): CartPrice {
    val left = cart.filterValues { it > 0 }.toMutableMap()
    val regular = round2(cart.entries.sumOf { (pid, q) -> unitPrice(pid) * q })
    val applied = linkedMapOf<COffer, Int>()
    val candidates = offers.filter { it.autoApply && it.items.isNotEmpty() }
        .map { o -> o to (o.items.entries.sumOf { (pid, q) -> unitPrice(pid) * q } - o.price) }
        .filter { (_, save) -> save > 0.0001 }
        .sortedByDescending { (_, save) -> save }
    for ((o, _) in candidates) {
        while (o.items.all { (pid, q) -> (left[pid] ?: 0) >= q }) {
            o.items.forEach { (pid, q) -> left[pid] = (left[pid] ?: 0) - q }
            applied[o] = (applied[o] ?: 0) + 1
        }
    }
    val total = applied.entries.sumOf { (o, n) -> o.price * n } + left.entries.sumOf { (pid, q) -> unitPrice(pid) * q }
    return CartPrice(round2(total), regular, applied)
}

/**
 * Convierte una compra (cesta y/o una oferta comprada directamente) en lineas por carril.
 * Reparte el precio de cada oferta entre sus productos segun su precio suelto (la suma cuadra al centimo).
 * Coge primero los carriles con mas stock. Devuelve null si no hay stock suficiente.
 */
fun buildLines(catalog: Catalog, cart: Map<Int, Int>, directOffer: COffer? = null): Pair<List<OrderLine>, Double>? {
    val stock = catalog.lanes.filter { it.enabled }.associate { it.lane to it.stock }.toMutableMap()
    fun take(pid: Int): Int? {
        val lane = catalog.lanes.filter { it.enabled && it.product.id == pid && (stock[it.lane] ?: 0) > 0 }
            .maxByOrNull { stock[it.lane] ?: 0 } ?: return null
        stock[lane.lane] = (stock[lane.lane] ?: 0) - 1
        return lane.lane
    }
    val unit = { pid: Int -> catalog.product(pid)?.price ?: 0.0 }
    val lines = mutableListOf<OrderLine>()

    fun addOffer(o: COffer): Boolean {
        val parts = o.items.flatMap { (pid, q) -> List(q) { pid } }
        val regular = parts.sumOf(unit)
        var assigned = 0.0
        for ((i, pid) in parts.withIndex()) {
            val lane = take(pid) ?: return false
            val p = catalog.product(pid) ?: return false
            val share = if (i == parts.lastIndex) round2(o.price - assigned)
            else round2(if (regular > 0) o.price * unit(pid) / regular else o.price / parts.size)
            assigned = round2(assigned + share)
            lines.add(OrderLine(lane, pid, p.name, share, p.adultOnly, o.id))
        }
        return true
    }

    if (directOffer != null && !addOffer(directOffer)) return null
    val price = priceCart(cart, unit, catalog.offers)
    val left = cart.filterValues { it > 0 }.toMutableMap()
    for ((o, n) in price.applied) {
        repeat(n) {
            if (!addOffer(o)) return null
            o.items.forEach { (pid, q) -> left[pid] = (left[pid] ?: 0) - q }
        }
    }
    for ((pid, q) in left) {
        val p = catalog.product(pid) ?: return null
        repeat(q) {
            val lane = take(pid) ?: return null
            lines.add(OrderLine(lane, pid, p.name, p.price, p.adultOnly))
        }
    }
    if (lines.isEmpty()) return null
    return lines to round2(lines.sumOf { it.price })
}
