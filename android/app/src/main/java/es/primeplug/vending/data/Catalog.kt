package es.primeplug.vending.data

import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/** Producto tal y como lo envia la web. */
data class CProduct(
    val id: Int,
    val code: String,
    val name: String,
    val description: String,
    val price: Double,
    val adultOnly: Boolean,
    val imageUrl: String,
    val categoryId: Int?,
    val hiddenDays: List<Int>
)

data class CLane(
    val lane: Int,
    val enabled: Boolean,
    val capacity: Int,
    var stock: Int,
    val product: CProduct,
    /** Sabor o variante de ese carril ("" = sin variante). */
    val variant: String = ""
)
data class CCategory(val id: Int, val name: String)
data class COffer(
    val id: Int,
    val name: String,
    val description: String,
    val price: Double,
    val imageUrl: String,
    val autoApply: Boolean,
    val items: Map<Int, Int> // productId -> cantidad
)
/** slot: "pantalla" (reposo a pantalla completa), "banner" (arriba) o "ambos". */
data class CAd(val id: Int, val kind: String, val url: String, val durationS: Int, val slot: String = "ambos") {
    val inBanner get() = slot != "pantalla"
    val fullScreen get() = slot != "banner"
}

data class Palette(
    val background: Int,
    val surface: Int,
    val text: Int,
    val muted: Int,
    val accent: Int,
    val button: Int,
    val buttonText: Int,
    val dark: Boolean
) {
    companion object {
        private fun c(hex: String) = (0xFF000000 or hex.removePrefix("#").toLong(16)).toInt()
        val NOCHE = Palette(c("#14102a"), c("#231c45"), c("#ffffff"), c("#a9a3c7"), c("#b98cff"), c("#7b3fe4"), c("#ffffff"), true)
        val GRAFITO = Palette(c("#0b0b0f"), c("#1c1c22"), c("#f5f5f7"), c("#8e8e93"), c("#0a84ff"), c("#0a84ff"), c("#ffffff"), true)

        fun parse(o: JSONObject?, fallback: Palette): Palette {
            val col = o?.optJSONObject("colors") ?: return fallback
            return try {
                Palette(
                    c(col.getString("background")), c(col.getString("surface")), c(col.getString("text")),
                    c(col.getString("muted")), c(col.getString("accent")), c(col.getString("button")),
                    c(col.getString("buttonText")), o.optBoolean("dark", true)
                )
            } catch (e: Exception) {
                fallback
            }
        }
    }
}

data class Visual(
    val theme: String = "noche",
    val allowNightToggle: Boolean = true,
    val layout: String = "cuadricula", // cuadricula | dosfilas | fila
    val autoMove: Boolean = true,
    val moveSpeed: String = "normal", // lento | normal | rapido
    val allowCart: Boolean = true,
    val maxCartItems: Int = 5,
    val showCategories: Boolean = true,
    val logoUrl: String = "",
    val footerLogoUrl: String = "",
    val logoTint: Boolean = true,
    val footerImageUrl: String = "",
    val welcome: String = "PRIMEPLUG",
    val footer: String = "",
    val instagram: String = "",
    val website: String = "",
    val reviews: String = "", // enlace del QR del pie
    val qrLabel: String = "Síguenos",
    val legalName: String = "",
    val legalNif: String = "",
    val legalAddress: String = "",
    val legalPhone: String = "",
    val idleSeconds: Int = 45,
    val bannerSeconds: Int = 6
) {
    /** Multiplicador de la duracion de las animaciones. */
    val speedFactor: Float get() = when (moveSpeed) { "lento" -> 1.6f; "rapido" -> 0.6f; else -> 1f }
}

/** Descuento por comprar varios productos: [(minimo, %)], p.ej. 2 -> 5 %, 3 -> 10 %. */
data class QtyDiscount(val tiers: List<Pair<Int, Double>>) {
    fun percentFor(count: Int): Double = tiers.filter { count >= it.first }.maxOfOrNull { it.second } ?: 0.0

    companion object {
        fun parse(o: JSONObject?): QtyDiscount? {
            if (o == null || !o.optBoolean("enabled", true)) return null
            val arr = o.optJSONArray("tiers") ?: return null
            val tiers = List(arr.length()) { i -> arr.getJSONObject(i).let { it.optInt("min") to it.optDouble("pct", 0.0) } }
                .filter { it.first >= 2 && it.second > 0 && it.second < 100 }
            return if (tiers.isEmpty()) null else QtyDiscount(tiers)
        }
    }
}

/** Luces tal y como las guarda la web (Maquinas -> Luces). */
data class LightsConfig(
    val on: Boolean = true,
    val mode: String = "arcoiris",
    val brightness: Int = 100, // 0-100
    val schedule: Boolean = false,
    val offFrom: String = "02:00",
    val offTo: String = "08:00"
) {
    companion object {
        fun parse(o: JSONObject?): LightsConfig? {
            if (o == null) return null
            val d = LightsConfig()
            return LightsConfig(
                on = o.optBoolean("on", d.on),
                mode = o.optString("mode", d.mode),
                brightness = o.optInt("brightness", d.brightness).coerceIn(0, 100),
                schedule = o.optBoolean("schedule", d.schedule),
                offFrom = o.optString("offFrom", d.offFrom),
                offTo = o.optString("offTo", d.offTo)
            )
        }
    }
}

/** Todo lo que la maquina necesita para vender, recibido de la web (o creado en local). */
data class Catalog(
    val lanes: List<CLane>,
    val categories: List<CCategory>,
    val offers: List<COffer>,
    val ads: List<CAd>,
    val visual: Visual,
    val day: Palette,
    val night: Palette,
    val fromServer: Boolean,
    /** null = la web no dice nada de las luces (no se tocan). */
    val lights: LightsConfig? = null,
    val qtyDiscount: QtyDiscount? = null,
    /** Id de la maquina en la web (para el QR de avisar de un problema). 0 = desconocido. */
    val machineId: Int = 0
) {
    /** Productos que se ven hoy (con stock sumado de todos sus carriles). */
    fun visibleProducts(today: Int = todayIndex()): List<Pair<CProduct, Int>> =
        lanes.filter { it.enabled && today !in it.product.hiddenDays }
            .groupBy { it.product.id }
            .map { (_, ls) -> ls.first().product to ls.sumOf { it.stock } }
            .sortedBy { (p, _) -> lanes.first { it.product.id == p.id }.lane }

    fun stockOf(productId: Int, today: Int = todayIndex()): Int =
        lanes.filter { it.enabled && it.product.id == productId && today !in it.product.hiddenDays }.sumOf { it.stock }

    fun product(id: Int): CProduct? = lanes.firstOrNull { it.product.id == id }?.product

    /**
     * Carriles entre los que el cliente elige cuando un producto esta en 2 o mas carriles
     * (cada carril = un sabor). Vacio si el producto esta en un solo carril.
     */
    fun variantLanes(productId: Int): List<CLane> {
        val ls = lanes.filter { it.enabled && it.product.id == productId }
        return if (ls.size >= 2) ls else emptyList()
    }

    /**
     * Carriles entre los que se elige dentro de un PACK: los del producto y los de los productos
     * con el MISMO CODIGO (p.ej. 3 vapers V600 de distinto sabor). Vacio si solo hay un carril.
     */
    fun packLanes(productId: Int, today: Int = todayIndex()): List<CLane> {
        val p = product(productId) ?: return emptyList()
        val code = p.code.trim().lowercase()
        val ls = lanes.filter {
            it.enabled && today !in it.product.hiddenDays &&
                (it.product.id == productId || (code.isNotEmpty() && it.product.code.trim().lowercase() == code))
        }
        return if (ls.size >= 2) ls else emptyList()
    }

    /** Stock para packs: el del producto mas el de sus "hermanos" con el mismo codigo. */
    fun packStock(productId: Int, today: Int = todayIndex()): Int =
        packLanes(productId, today).takeIf { it.isNotEmpty() }?.sumOf { it.stock } ?: stockOf(productId, today)

    /** Nombre del carril para el cliente: el sabor escrito en la web, el nombre del producto o "Carril 301". */
    fun laneLabel(l: CLane): String = l.variant.ifBlank {
        if (lanes.count { it.enabled && it.product.id == l.product.id } > 1) "Carril ${l.lane}" else l.product.name
    }

    /** Ofertas que se pueden vender ahora (todos sus productos visibles y con stock). */
    fun availableOffers(today: Int = todayIndex()): List<COffer> =
        offers.filter { o -> o.items.isNotEmpty() && o.items.all { (pid, q) -> packStock(pid, today) >= q } }

    companion object {
        /** 0 = domingo ... 6 = sabado (igual que en la web). */
        fun todayIndex(): Int = Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1

        fun parse(json: String): Catalog {
            val o = JSONObject(json)
            val lanes = mutableListOf<CLane>()
            val la = o.optJSONArray("lanes") ?: JSONArray()
            for (i in 0 until la.length()) {
                val l = la.getJSONObject(i)
                val p = l.getJSONObject("product")
                val hd = p.optJSONArray("hiddenDays") ?: JSONArray()
                lanes.add(
                    CLane(
                        lane = l.getInt("lane"),
                        enabled = l.optBoolean("enabled", true),
                        capacity = l.optInt("capacity", 9),
                        stock = l.optInt("stock", 0),
                        variant = l.optString("variant", "").trim(),
                        product = CProduct(
                            id = p.getInt("id"),
                            code = p.optString("code"),
                            name = p.optString("name"),
                            description = p.optString("description"),
                            price = p.optDouble("price", 0.0),
                            adultOnly = p.optBoolean("adultOnly"),
                            imageUrl = p.optString("imageUrl"),
                            categoryId = if (p.isNull("categoryId")) null else p.optInt("categoryId"),
                            hiddenDays = List(hd.length()) { hd.getInt(it) }
                        )
                    )
                )
            }
            val cats = o.optJSONArray("categories") ?: JSONArray()
            val categories = List(cats.length()) { cats.getJSONObject(it).let { c -> CCategory(c.getInt("id"), c.optString("name")) } }
            val ofs = o.optJSONArray("offers") ?: JSONArray()
            val offers = List(ofs.length()) { i ->
                val f = ofs.getJSONObject(i)
                val its = f.optJSONArray("items") ?: JSONArray()
                COffer(
                    f.getInt("id"), f.optString("name"), f.optString("description"), f.optDouble("price", 0.0),
                    f.optString("imageUrl"), f.optBoolean("autoApply"),
                    (0 until its.length()).associate { j -> its.getJSONObject(j).let { it.getInt("productId") to it.optInt("qty", 1) } }
                )
            }
            val ad = o.optJSONArray("ads") ?: JSONArray()
            val ads = List(ad.length()) { i ->
                ad.getJSONObject(i).let { CAd(it.getInt("id"), it.optString("kind"), it.optString("url"), it.optInt("durationS", 8), it.optString("slot", "ambos")) }
            }
            val v = o.optJSONObject("visual") ?: JSONObject()
            val visual = Visual(
                theme = v.optString("theme", "noche"),
                allowNightToggle = v.optBoolean("allowNightToggle", true),
                layout = when (val l = v.optString("layout", "cuadricula")) {
                    "carrusel", "escaparate" -> "fila"
                    "filas" -> "dosfilas"
                    else -> l
                },
                autoMove = v.optBoolean("autoMove", true),
                moveSpeed = v.optString("moveSpeed", "normal"),
                allowCart = v.optBoolean("allowCart", true),
                maxCartItems = v.optInt("maxCartItems", 5).coerceIn(1, 15),
                showCategories = v.optBoolean("showCategories", true),
                logoUrl = v.optString("logoUrl"),
                footerLogoUrl = v.optString("footerLogoUrl"),
                logoTint = v.optBoolean("logoTint", true),
                footerImageUrl = v.optString("footerImageUrl"),
                welcome = v.optString("welcome", "PRIMEPLUG"),
                footer = v.optString("footer"),
                instagram = v.optString("instagram"),
                website = v.optString("website"),
                reviews = v.optString("reviews"),
                qrLabel = v.optString("qrLabel", "Síguenos"),
                legalName = v.optString("legalName", ""),
                legalNif = v.optString("legalNif", ""),
                legalAddress = v.optString("legalAddress", ""),
                legalPhone = v.optString("legalPhone", ""),
                idleSeconds = v.optInt("idleSeconds", 45).coerceIn(10, 600),
                bannerSeconds = v.optInt("bannerSeconds", 6).coerceIn(3, 60)
            )
            val th = o.optJSONObject("themes")
            return Catalog(
                lanes, categories, offers, ads, visual,
                Palette.parse(th?.optJSONObject("day"), Palette.NOCHE),
                Palette.parse(th?.optJSONObject("night"), Palette.GRAFITO),
                fromServer = true,
                lights = LightsConfig.parse(o.optJSONObject("lights")),
                qtyDiscount = QtyDiscount.parse(o.optJSONObject("qtyDiscount")),
                machineId = o.optJSONObject("machine")?.optInt("id", 0) ?: 0
            )
        }

        /** Modo sin web: los productos del panel de administracion local (como la version anterior). */
        fun fromLocal(products: List<Product>, title: String): Catalog {
            val lanes = products.filter { it.enabled }.mapIndexed { i, p ->
                CLane(
                    p.lane, true, p.capacity, p.stock,
                    CProduct(-(i + 1), p.code, p.name, "", p.price, p.adultOnly, "", null, emptyList())
                )
            }
            return Catalog(
                lanes, emptyList(), emptyList(), emptyList(),
                Visual(welcome = title, showCategories = false, allowCart = false),
                Palette.NOCHE, Palette.GRAFITO, fromServer = false
            )
        }
    }
}
