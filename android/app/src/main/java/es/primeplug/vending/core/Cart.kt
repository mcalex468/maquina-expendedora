package es.primeplug.vending.core

import es.primeplug.vending.data.COffer
import es.primeplug.vending.data.Catalog
import es.primeplug.vending.data.QtyDiscount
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
    val applied: Map<COffer, Int>,
    /** % de descuento por cantidad aplicado (0 = ninguno). No se acumula con ofertas. */
    val qtyPct: Double = 0.0
) {
    val savings: Double get() = round2(regular - total)
}

fun round2(v: Double): Double = (v * 100).roundToLong() / 100.0

/**
 * Precio de la cesta. Si hay ofertas "aplicar en la cesta" cuyos productos estan en la cesta,
 * se aplican (primero las que mas ahorran) tantas veces como quepan.
 */
fun priceCart(cart: Map<Int, Int>, unitPrice: (Int) -> Double, offers: List<COffer>, qty: QtyDiscount? = null): CartPrice {
    val withOffers = priceWithOffers(cart, unitPrice, offers)
    val pct = qty?.percentFor(cart.values.filter { it > 0 }.sum()) ?: 0.0
    if (pct <= 0.0) return withOffers
    // Descuento por cantidad (no acumulable con packs): se queda lo que mas le conviene al cliente
    val byQty = round2(withOffers.regular * (1 - pct / 100.0))
    return if (byQty < withOffers.total - 0.001) CartPrice(byQty, withOffers.regular, emptyMap(), pct) else withOffers
}

private fun priceWithOffers(cart: Map<Int, Int>, unitPrice: (Int) -> Double, offers: List<COffer>): CartPrice {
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
/** En los sabores elegidos: "sorpresa" (cualquier carril). */
const val ANY_LANE = -1

/**
 * Precio de toda la cesta: packs metidos a mano (a su precio) + productos sueltos
 * (con ofertas automaticas y, si no hay packs, el descuento por cantidad).
 */
fun priceAll(catalog: Catalog, cart: Map<Int, Int>, packs: Map<COffer, Int>): CartPrice {
    val unit = { pid: Int -> catalog.product(pid)?.price ?: 0.0 }
    val loose = priceCart(cart, unit, catalog.offers, if (packs.isEmpty()) catalog.qtyDiscount else null)
    if (packs.isEmpty()) return loose
    val packTotal = packs.entries.sumOf { (o, n) -> o.price * n }
    val packRegular = packs.entries.sumOf { (o, n) -> o.items.entries.sumOf { (pid, q) -> unit(pid) * q } * n }
    val applied = loose.applied.toMutableMap()
    packs.forEach { (o, n) -> applied[o] = (applied[o] ?: 0) + n }
    return CartPrice(round2(loose.total + packTotal), round2(loose.regular + packRegular), applied, 0.0)
}

fun buildLines(
    catalog: Catalog,
    cart: Map<Int, Int>,
    directOffer: COffer? = null,
    packs: Map<COffer, Int> = emptyMap(),
    /** Sabores elegidos: producto -> carriles elegidos (uno por unidad, en orden). */
    prefs: Map<Int, List<Int>> = emptyMap()
): Pair<List<OrderLine>, Double>? {
    val stock = catalog.lanes.filter { it.enabled }.associate { it.lane to it.stock }.toMutableMap()
    val pending = prefs.mapValues { it.value.toMutableList() }
    /** pack = true: en un pack elegido por el cliente vale un carril de un producto con el mismo codigo. */
    fun allowed(pid: Int, pack: Boolean): Set<Int> =
        (if (pack) catalog.packLanes(pid).map { it.lane } else emptyList()).ifEmpty {
            catalog.lanes.filter { it.enabled && it.product.id == pid }.map { it.lane }
        }.toSet()

    fun take(pid: Int, pack: Boolean = false): Int? {
        val ok = allowed(pid, pack)
        // primero el sabor que eligio el cliente
        val q = pending[pid]
        if (q != null && q.isNotEmpty()) {
            val want = q.removeAt(0)
            if (want != ANY_LANE) {
                if ((stock[want] ?: 0) > 0 && want in ok) {
                    stock[want] = (stock[want] ?: 0) - 1
                    return want
                }
                return null // el sabor elegido ya no queda
            }
        }
        val lane = catalog.lanes.filter { it.enabled && it.lane in ok && (stock[it.lane] ?: 0) > 0 }
            .maxByOrNull { stock[it.lane] ?: 0 } ?: return null
        stock[lane.lane] = (stock[lane.lane] ?: 0) - 1
        return lane.lane
    }
    val unit = { pid: Int -> catalog.product(pid)?.price ?: 0.0 }
    val lines = mutableListOf<OrderLine>()

    fun addOffer(o: COffer, pack: Boolean = false): Boolean {
        val parts = o.items.flatMap { (pid, q) -> List(q) { pid } }
        val regular = parts.sumOf(unit)
        var assigned = 0.0
        for ((i, pid) in parts.withIndex()) {
            val lane = take(pid, pack) ?: return false
            // el producto real es el del carril (puede ser otro sabor con el mismo codigo)
            val p = catalog.lanes.firstOrNull { it.lane == lane }?.product ?: catalog.product(pid) ?: return false
            val share = if (i == parts.lastIndex) round2(o.price - assigned)
            else round2(if (regular > 0) o.price * unit(pid) / regular else o.price / parts.size)
            assigned = round2(assigned + share)
            lines.add(OrderLine(lane, p.id, p.name, share, p.adultOnly, o.id))
        }
        return true
    }

    if (directOffer != null && !addOffer(directOffer, pack = true)) return null
    for ((o, n) in packs) repeat(n) { if (!addOffer(o, pack = true)) return null }
    // Con packs no se aplica el descuento por cantidad (no acumulable)
    val price = priceCart(cart, unit, catalog.offers, if (directOffer == null && packs.isEmpty()) catalog.qtyDiscount else null)
    val left = cart.filterValues { it > 0 }.toMutableMap()
    for ((o, n) in price.applied) {
        repeat(n) {
            if (!addOffer(o)) return null
            o.items.forEach { (pid, q) -> left[pid] = (left[pid] ?: 0) - q }
        }
    }
    val firstLoose = lines.size
    for ((pid, q) in left) {
        val p = catalog.product(pid) ?: return null
        repeat(q) {
            val lane = take(pid) ?: return null
            lines.add(OrderLine(lane, pid, p.name, p.price, p.adultOnly))
        }
    }
    if (lines.isEmpty()) return null
    if (price.qtyPct > 0.0) {
        // Repartir el descuento entre las lineas; la ultima cuadra el total al centimo
        val loose = lines.subList(firstLoose, lines.size)
        var assigned = 0.0
        for (i in loose.indices) {
            val l = loose[i]
            val np = if (i == loose.lastIndex) round2(price.total - assigned) else round2(l.price * (1 - price.qtyPct / 100.0))
            assigned = round2(assigned + np)
            loose[i] = l.copy(price = np)
        }
    }
    return lines to round2(lines.sumOf { it.price })
}
