package es.primeplug.vending.ui

import android.animation.ValueAnimator
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.view.animation.LinearInterpolator
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import android.widget.VideoView
import es.primeplug.vending.Machine
import es.primeplug.vending.core.LineResult
import es.primeplug.vending.core.OrderLine
import es.primeplug.vending.core.OrderOutcome
import es.primeplug.vending.core.OrderRunner
import es.primeplug.vending.core.SaleResult
import es.primeplug.vending.core.SaleStage
import es.primeplug.vending.core.ANY_LANE
import es.primeplug.vending.core.buildLines
import es.primeplug.vending.core.priceCart
import es.primeplug.vending.data.CAd
import es.primeplug.vending.data.CLane
import es.primeplug.vending.data.COffer
import es.primeplug.vending.data.CProduct
import es.primeplug.vending.data.Catalog
import es.primeplug.vending.data.Palette

/**
 * Pantalla de venta para el cliente (v0.2): lo que se ve lo decide la web (App visual).
 * - 4 estilos: carrusel, cuadricula, escaparate y filas, con movimiento automatico.
 * - Categorias + "Ofertas", cesta con ofertas automaticas, modo dia/noche, anuncios en reposo.
 * - Logo arriba al centro, imagen de pie abajo a la izquierda, Instagram/web y QR de resenas abajo a la derecha.
 * Administracion: tocar 5 veces seguidas la esquina superior izquierda -> PIN.
 */
class MainActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private lateinit var root: FrameLayout
    private lateinit var content: FrameLayout
    private var adsLayer: FrameLayout? = null

    private var catalog: Catalog = Machine.catalog()
    private var night = false
    private var category: Int? = ALL // ALL, OFFERS o id de categoria
    private val cart = linkedMapOf<Int, Int>() // productId -> cantidad
    private val packs = linkedMapOf<Int, Int>() // offerId -> cantidad (packs metidos en la cesta)

    private fun packMap(): Map<COffer, Int> =
        packs.mapNotNull { (id, n) -> catalog.offers.firstOrNull { it.id == id }?.let { it to n } }.toMap()

    /** Sabores elegidos: producto -> carril elegido por cada unidad (ANY_LANE = sorpresa). */
    private val prefs = linkedMapOf<Int, MutableList<Int>>()

    private fun clearCart() {
        cart.clear()
        packs.clear()
        prefs.clear()
    }

    private fun prefsSnapshot(): Map<Int, List<Int>> = prefs.mapValues { it.value.toList() }

    /** Comprueba que todo lo de la cesta (con sabores) se puede servir. */
    private fun cartFits(): Boolean {
        trimPrefs() // quita sabores de unidades que ya no estan (p.ej. si se cancelo el selector)
        return buildLines(catalog, cart, null, packMap(), prefsSnapshot()) != null
    }

    /** Unidades de un producto en la cesta (sueltas + dentro de packs). */
    private fun unitsOf(pid: Int) = (cart[pid] ?: 0) + packMap().entries.sum { (o, n) -> (o.items[pid] ?: 0) * n }

    /** Quita sabores sobrantes al quitar unidades. */
    private fun trimPrefs() {
        for (pid in prefs.keys.toList()) {
            val l = prefs[pid] ?: continue
            val total = unitsOf(pid)
            while (l.size > total) l.removeAt(l.lastIndex)
            if (l.isEmpty()) prefs.remove(pid)
        }
    }

    private fun variantsLeft(pid: Int, pack: Boolean = false): List<Pair<CLane, Int>> =
        (if (pack) catalog.packLanes(pid) else catalog.variantLanes(pid))
            .map { l -> l to (l.stock - prefs.values.sumOf { v -> v.count { it == l.lane } }) }

    // ---------------------------------------------------------------- elegir sabor
    private var chooser: FrameLayout? = null

    private fun closeChooser() {
        chooser?.let { root.removeView(it) }
        chooser = null
    }

    /**
     * Si el producto tiene varios sabores, pregunta cual quiere (o "sorpresa").
     * Si no tiene, llama directamente con ANY_LANE.
     */
    private fun chooseVariant(p: CProduct, subtitle: String?, pack: Boolean = false, onPick: (Int) -> Unit) {
        val opts = variantsLeft(p.id, pack)
        if (opts.isEmpty()) {
            onPick(ANY_LANE)
            return
        }
        closeChooser()
        val dim = FrameLayout(this)
        dim.setBackgroundColor(Color.argb(170, 0, 0, 0))
        dim.isClickable = true
        dim.setOnClickListener { closeChooser() }
        val box = LinearLayout(this)
        box.orientation = LinearLayout.VERTICAL
        box.isClickable = true
        box.background = rounded(pal.background, 36)
        box.setPadding(dp(36), dp(36), dp(36), dp(32))
        box.addView(label("Elige el sabor", 40f, pal.text, bold = true))
        val sub = if (pack) "Para tu pack" + (subtitle?.let { " · $it" } ?: "") else p.name + (subtitle?.let { " · $it" } ?: "")
        box.addView(label(sub, 22f, pal.muted).apply { setPadding(0, dp(6), 0, dp(20)) })
        for ((lane, left) in opts) {
            val ok = left > 0
            val name = catalog.laneLabel(lane)
            val b = pill(if (ok) name else "$name · agotado", if (ok) pal.surface else mix(pal.surface, pal.background, 0.5f),
                if (ok) pal.text else pal.muted, 26f)
            b.setPadding(dp(28), dp(26), dp(28), dp(26))
            if (ok) b.setOnClickListener {
                closeChooser()
                onPick(lane.lane)
            }
            box.addView(b, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { bottomMargin = dp(12) })
        }
        if (opts.any { it.second > 0 }) {
            val any = pill("Sorpresa (cualquiera)", pal.button, pal.buttonText, 24f)
            any.setPadding(dp(28), dp(22), dp(28), dp(22))
            any.setOnClickListener {
                closeChooser()
                onPick(ANY_LANE)
            }
            box.addView(any, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(6) })
        }
        val cancel = label("Cancelar", 22f, pal.muted, center = true)
        cancel.setPadding(0, dp(22), 0, 0)
        cancel.setOnClickListener { closeChooser() }
        box.addView(cancel, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        dim.addView(box, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.CENTER).apply { setMargins(dp(48), 0, dp(48), 0) })
        root.addView(dim, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        chooser = dim
    }

    /** Pregunta el sabor de cada unidad que lo necesite, una tras otra. */
    private fun chooseAll(units: List<CProduct>, done: (List<Pair<Int, Int>>) -> Unit) { // siempre para packs
        val acc = mutableListOf<Pair<Int, Int>>()
        fun next(i: Int) {
            if (i >= units.size) {
                done(acc)
                return
            }
            val p = units[i]
            val sub = if (units.size > 1) "${i + 1} de ${units.size}" else null
            chooseVariant(p, sub, pack = true) { lane ->
                acc.add(p.id to lane)
                // reservar ya para que el siguiente vea el stock que queda
                prefs.getOrPut(p.id) { mutableListOf() }.add(lane)
                next(i + 1)
            }
        }
        next(0)
    }

    private fun cartEmpty() = cart.isEmpty() && packs.isEmpty()
    private var busy = false
    private var runner: OrderRunner? = null
    private var stageView: TextView? = null
    private var cancelButton: TextView? = null
    private var mover: Runnable? = null
    private var pausedUntil = 0L
    private var lastTouch = System.currentTimeMillis()
    private var cornerTaps = 0
    private var cornerFirstTap = 0L
    private var adIndex = 0
    private var dirty = false
    private var arrowAnim: ValueAnimator? = null

    private val pal: Palette get() = if (night) catalog.night else catalog.day

    /** true mientras se ve la pantalla de resultado (gracias / error): no se tapa con la tienda ni con anuncios. */
    private var showingResult = false

    private val onCatalog: (Catalog) -> Unit = {
        if (busy || adsLayer != null || showingResult) {
            dirty = true
        } else {
            catalog = Machine.catalog()
            showStore()
        }
    }

    private val idleCheck = object : Runnable {
        override fun run() {
            val idleMs = catalog.visual.idleSeconds * 1000L
            if (!busy && !showingResult && adsLayer == null && ageLayer == null && System.currentTimeMillis() - lastTouch > idleMs) {
                closeDetail()
                closeCartSheet()
                closeChooser()
                closeAgeCheck()
                if (!cartEmpty()) {
                    clearCart()
                    showStore()
                }
                showAds()
            }
            ui.postDelayed(this, 2000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        root = FrameLayout(this)
        content = FrameLayout(this)
        root.addView(content, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        val corner = View(this)
        corner.setOnClickListener { onCornerTap() }
        root.addView(corner, FrameLayout.LayoutParams(dp(150), dp(150), Gravity.TOP or Gravity.START))
        setContentView(root)
        Machine.start()
        Machine.sync.addListener(onCatalog)
        showStore()
    }

    override fun onDestroy() {
        Machine.sync.removeListener(onCatalog)
        super.onDestroy()
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
        lastTouch = System.currentTimeMillis()
        ui.post(idleCheck)
        if (!busy) {
            catalog = Machine.catalog()
            showStore()
        }
    }

    override fun onPause() {
        super.onPause()
        ui.removeCallbacks(idleCheck)
        stopMover()
    }

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        lastTouch = System.currentTimeMillis()
        pausedUntil = lastTouch + 8000 // al tocar, el movimiento automatico se para un rato
        return super.dispatchTouchEvent(ev)
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
        // Bloqueado: el cliente no debe salir de la app
    }

    // ================================================================ tienda
    private fun showStore() {
        if (showingResult) {
            showingResult = false
            catalog = Machine.catalog()
            lastTouch = System.currentTimeMillis()
        }
        trimPrefs()
        stopMover()
        stopBanner()
        stageView = null
        cancelButton = null
        content.removeAllViews()
        content.background = null
        arrowAnim?.cancel()
        root.setBackgroundColor(pal.background)
        val v = catalog.visual

        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.setPadding(dp(24), dp(20), dp(24), dp(16))

        val bw = resources.displayMetrics.widthPixels - dp(48)
        col.addView(banner(), LinearLayout.LayoutParams(MATCH_PARENT, (bw * 0.4f).toInt()))
        if (v.showCategories) categoryTabs()?.let { col.addView(it, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(16) }) }

        val area = FrameLayout(this)
        col.addView(area, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f).apply { topMargin = dp(14) })
        fillProducts(area)

        if (v.allowCart) col.addView(strip(), LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(14) })
        col.addView(footer(), LinearLayout.LayoutParams(MATCH_PARENT, dp(140)).apply { topMargin = dp(12) })
        content.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    // ---------------------------------------------------------------- banner de anuncios
    private var bannerIndex = 0
    private var bannerTick: Runnable? = null

    private fun stopBanner() {
        bannerTick?.let { ui.removeCallbacks(it) }
        bannerTick = null
    }

    /** Rectangulo de arriba: van rotando los anuncios de banner. Si no hay, sale el logo. */
    private fun banner(): View {
        val box = FrameLayout(this)
        box.background = rounded(pal.surface, 32)
        box.clipToOutline = true
        val ads = catalog.ads.filter { it.inBanner && it.url.isNotBlank() && (it.kind != "video" || Machine.sync.localMedia(it.url) != null) }
        if (ads.isEmpty()) {
            val v = catalog.visual
            if (v.logoUrl.isNotBlank()) {
                val img = ImageView(this)
                img.scaleType = ImageView.ScaleType.FIT_CENTER
                img.setPadding(dp(60), dp(40), dp(60), dp(40))
                Images.load(img, v.logoUrl, Machine.sync, 900)
                if (v.logoTint) img.setColorFilter(pal.text, android.graphics.PorterDuff.Mode.SRC_IN)
                box.addView(img, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            } else {
                box.addView(label("PRIMEPLUG", 56f, pal.text, bold = true, center = true),
                    FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
            }
            return box
        }
        val dots = LinearLayout(this)
        dots.orientation = LinearLayout.HORIZONTAL
        val dotViews = ads.map { View(this) }
        if (ads.size > 1) dotViews.forEach { d ->
            dots.addView(d, LinearLayout.LayoutParams(dp(10), dp(10)).apply { marginStart = dp(4); marginEnd = dp(4) })
        }
        fun paintDots(i: Int) = dotViews.forEachIndexed { j, d ->
            d.background = rounded(Color.WHITE, 5)
            d.alpha = if (j == i) 1f else 0.45f
            d.layoutParams = (d.layoutParams as? LinearLayout.LayoutParams)?.apply { width = dp(if (j == i) 26 else 10) }
        }
        fun bannerView(ad: CAd): View = if (ad.kind == "video") {
            VideoView(this).apply {
                setVideoURI(Uri.fromFile(Machine.sync.localMedia(ad.url)))
                setOnPreparedListener { mp -> mp.setVolume(0f, 0f); mp.isLooping = true; start() }
            }
        } else ImageView(this).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            Images.load(this, ad.url, Machine.sync, 1200)
        }
        fun show(i: Int, animate: Boolean) {
            val ad = ads[i % ads.size]
            val view = bannerView(ad)
            val old = (0 until box.childCount).map { box.getChildAt(it) }.filter { it !== dots }
            box.addView(view, 0, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            if (animate) {
                view.alpha = 0f
                view.animate().alpha(1f).setDuration(600).withEndAction { old.forEach { box.removeView(it) } }.start()
            } else old.forEach { box.removeView(it) }
            if (ads.size > 1) paintDots(i % ads.size)
        }
        box.addView(dots, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = dp(14) })
        bannerIndex %= ads.size
        show(bannerIndex, false)
        if (ads.size > 1) {
            val r = object : Runnable {
                override fun run() {
                    if (!busy) {
                        bannerIndex = (bannerIndex + 1) % ads.size
                        show(bannerIndex, true)
                    }
                    ui.postDelayed(this, catalog.visual.bannerSeconds * 1000L)
                }
            }
            bannerTick = r
            ui.postDelayed(r, catalog.visual.bannerSeconds * 1000L)
        }
        return box
    }

    private fun categoryTabs(): View? {
        val visible = catalog.visibleProducts()
        val cats = catalog.categories.filter { c -> visible.any { it.first.categoryId == c.id } }
        val offers = catalog.availableOffers()
        if (cats.isEmpty() && offers.isEmpty()) {
            category = ALL
            return null
        }
        if (category == OFFERS && offers.isEmpty()) category = ALL
        if (category != ALL && category != OFFERS && cats.none { it.id == category }) category = ALL
        val row = LinearLayout(this)
        row.orientation = LinearLayout.HORIZONTAL
        val tabs = mutableListOf<Pair<Int?, String>>(ALL to "Todo")
        if (offers.isNotEmpty()) tabs.add(OFFERS to "Ofertas")
        cats.forEach { tabs.add(it.id to it.name) }
        for ((id, name) in tabs) {
            val sel = id == category
            val chip = pill(name, if (sel) pal.button else pal.surface, if (sel) pal.buttonText else pal.text, 21f)
            chip.setPadding(dp(28), dp(14), dp(28), dp(14))
            chip.setOnClickListener {
                category = id
                showStore()
            }
            row.addView(chip, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { marginEnd = dp(10) })
        }
        val sc = HorizontalScrollView(this)
        sc.isHorizontalScrollBarEnabled = false
        sc.addView(row)
        return sc
    }

    /** Tarjetas que tocan segun la pestana: ofertas primero en "Todo". */
    private sealed class Item {
        /** lane != null: tarjeta de un sabor concreto (producto repartido en varios carriles). */
        class P(val p: CProduct, val stock: Int, val lane: CLane? = null) : Item()
        class O(val o: COffer) : Item()
    }

    /** Un producto en varios carriles sale como una tarjeta por sabor ("Vaper 600 Mango"). */
    private fun expand(list: List<Pair<CProduct, Int>>): List<Item.P> = list.flatMap { (p, st) ->
        val vl = catalog.variantLanes(p.id)
        if (vl.isEmpty()) listOf(Item.P(p, st)) else vl.map { Item.P(p, it.stock, it) }
    }

    /** Nombre para el cliente: si el sabor ya empieza como el producto se usa tal cual, si no "Producto Sabor". */
    private fun titleOf(p: CProduct, lane: CLane?): String {
        if (lane == null) return p.name
        val v = lane.variant.trim()
        if (v.isBlank()) return "${p.name} · Carril ${lane.lane}"
        val first = p.name.trim().substringBefore(' ').lowercase()
        return if (first.isNotEmpty() && v.lowercase().startsWith(first)) v else "${p.name} $v"
    }

    private fun laneInCart(p: CProduct, lane: CLane?): Int =
        if (lane == null) cart[p.id] ?: 0 else prefs[p.id]?.count { it == lane.lane } ?: 0

    private fun items(): List<Item> {
        val prods = catalog.visibleProducts()
        val offers = catalog.availableOffers()
        return when (category) {
            OFFERS -> offers.map { Item.O(it) }
            ALL -> offers.map { Item.O(it) } + expand(prods)
            else -> expand(prods.filter { it.first.categoryId == category })
        }
    }

    private fun fillProducts(area: FrameLayout) {
        val list = items()
        if (list.isEmpty()) {
            area.addView(label("Ahora mismo no hay productos disponibles", 26f, pal.muted, center = true),
                FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.CENTER))
            return
        }
        when (catalog.visual.layout) {
            "dosfilas" -> twoRowsLayout(area, list)
            "fila" -> carouselLayout(area, list)
            else -> gridLayout(area, list)
        }
    }

    // ---------------------------------------------------------------- estilos
    /** Cuadricula de 3 columnas (9 a la vista). Si no caben, baja sola despacio. */
    private fun gridLayout(area: FrameLayout, list: List<Item>) {
        val gap = dp(12)
        val w = resources.displayMetrics.widthPixels - dp(48)
        val cardW = (w - 2 * gap) / 3
        val cardH = (cardW * 1.5f).toInt()
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        list.chunked(3).forEach { triple ->
            val row = LinearLayout(this)
            row.orientation = LinearLayout.HORIZONTAL
            triple.forEachIndexed { i, it ->
                row.addView(card(it, big = false), LinearLayout.LayoutParams(cardW, cardH).apply { if (i < 2) marginEnd = gap })
            }
            col.addView(row, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { bottomMargin = gap })
        }
        val sc = ScrollView(this)
        sc.isVerticalScrollBarEnabled = false
        sc.addView(col)
        area.addView(sc, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        autoScroll(sc)
    }

    /** Dos filas que se deslizan de lado, cada una en un sentido. */
    private fun twoRowsLayout(area: FrameLayout, list: List<Item>) {
        val gap = dp(14)
        val half = (list.size + 1) / 2
        val rows = listOf(list.take(half), list.drop(half).ifEmpty { list })
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.gravity = Gravity.CENTER_VERTICAL
        val scrolls = mutableListOf<HorizontalScrollView>()
        rows.forEachIndexed { r, items ->
            val row = LinearLayout(this)
            row.orientation = LinearLayout.HORIZONTAL
            items.forEachIndexed { i, it ->
                row.addView(card(it, big = false), LinearLayout.LayoutParams(dp(250), MATCH_PARENT).apply { if (i < items.lastIndex) marginEnd = gap })
            }
            val sc = HorizontalScrollView(this)
            sc.isHorizontalScrollBarEnabled = false
            sc.addView(row, FrameLayout.LayoutParams(WRAP_CONTENT, MATCH_PARENT))
            scrolls.add(sc)
            col.addView(sc, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f).apply { if (r == 0) bottomMargin = gap })
        }
        area.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        if (!catalog.visual.autoMove) return
        val step = maxOf(1, (dp(2) / catalog.visual.speedFactor).toInt())
        val dir = intArrayOf(1, -1)
        var started = false
        val r = object : Runnable {
            override fun run() {
                if (!started) {
                    // la segunda fila empieza por el final y va al reves
                    scrolls.getOrNull(1)?.let { it.scrollTo((it.getChildAt(0)?.width ?: 0), 0) }
                    started = true
                }
                if (System.currentTimeMillis() >= pausedUntil && !busy) {
                    scrolls.forEachIndexed { i, sc ->
                        val max = (sc.getChildAt(0)?.width ?: 0) - sc.width
                        if (max > 0) {
                            if (sc.scrollX >= max) dir[i] = -1 else if (sc.scrollX <= 0) dir[i] = 1
                            sc.scrollBy(dir[i] * step, 0)
                        }
                    }
                }
                ui.postDelayed(this, 33)
            }
        }
        mover = r
        ui.postDelayed(r, 1500)
    }

    private fun rowsLayout(area: FrameLayout, list: List<Item>) {
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        list.forEach { col.addView(rowCard(it), LinearLayout.LayoutParams(MATCH_PARENT, dp(220)).apply { bottomMargin = dp(14) }) }
        val sc = ScrollView(this)
        sc.isVerticalScrollBarEnabled = false
        sc.addView(col)
        area.addView(sc, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        autoScroll(sc)
    }

    /** Tarjetas grandes una al lado de otra; pasan solas a la siguiente. */
    private fun carouselLayout(area: FrameLayout, list: List<Item>) {
        val w = resources.displayMetrics.widthPixels - dp(56)
        val cardW = (w * 0.82f).toInt()
        val gap = dp(20)
        val row = LinearLayout(this)
        row.orientation = LinearLayout.HORIZONTAL
        row.setPadding((w - cardW) / 2, 0, (w - cardW) / 2, 0)
        list.forEachIndexed { i, it ->
            row.addView(card(it, big = true), LinearLayout.LayoutParams(cardW, MATCH_PARENT).apply { if (i < list.lastIndex) marginEnd = gap })
        }
        val sc = object : HorizontalScrollView(this) {
            override fun onTouchEvent(ev: MotionEvent): Boolean {
                val r = super.onTouchEvent(ev)
                if (ev.action == MotionEvent.ACTION_UP || ev.action == MotionEvent.ACTION_CANCEL) {
                    // encajar en la tarjeta mas cercana
                    val step = cardW + gap
                    post { smoothScrollTo(((scrollX + step / 2) / step) * step, 0) }
                }
                return r
            }
        }
        sc.isHorizontalScrollBarEnabled = false
        sc.addView(row, FrameLayout.LayoutParams(WRAP_CONTENT, MATCH_PARENT))
        area.addView(sc, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        if (list.size > 1) autoPage(list.size) { i -> sc.smoothScrollTo(i * (cardW + gap), 0) }
    }

    /** Un producto grande en el centro y miniaturas debajo. */
    private fun showcaseLayout(area: FrameLayout, list: List<Item>) {
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        val stage = FrameLayout(this)
        col.addView(stage, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        val thumbs = LinearLayout(this)
        thumbs.orientation = LinearLayout.HORIZONTAL
        val tsc = HorizontalScrollView(this)
        tsc.isHorizontalScrollBarEnabled = false
        tsc.addView(thumbs)
        col.addView(tsc, LinearLayout.LayoutParams(MATCH_PARENT, dp(170)).apply { topMargin = dp(16) })
        val thumbViews = list.map { thumb(it) }
        var current = -1
        fun show(i: Int) {
            if (i == current) return
            current = i
            val next = card(list[i], big = true)
            next.alpha = 0f
            stage.addView(next, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            next.animate().alpha(1f).setDuration((450 * catalog.visual.speedFactor).toLong()).withEndAction {
                while (stage.childCount > 1) stage.removeViewAt(0)
            }.start()
            thumbViews.forEachIndexed { j, t -> t.alpha = if (j == i) 1f else 0.5f }
            val t = thumbViews[i]
            tsc.post { tsc.smoothScrollTo(maxOf(0, t.left - (tsc.width - t.width) / 2), 0) }
        }
        thumbViews.forEachIndexed { i, t ->
            t.setOnClickListener { show(i); pager?.set(i) }
            thumbs.addView(t, LinearLayout.LayoutParams(dp(150), MATCH_PARENT).apply { marginEnd = dp(12) })
        }
        area.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        show(0)
        if (list.size > 1) autoPage(list.size) { show(it) }
    }

    // ---------------------------------------------------------------- movimiento automatico
    private class Pager(var index: Int) {
        fun set(i: Int) { index = i }
    }
    private var pager: Pager? = null

    private fun stopMover() {
        stopBanner()
        mover?.let { ui.removeCallbacks(it) }
        mover = null
        pager = null
    }

    private fun autoPage(count: Int, go: (Int) -> Unit) {
        if (!catalog.visual.autoMove) return
        val p = Pager(0)
        pager = p
        val delay = (5000 * catalog.visual.speedFactor).toLong()
        val r = object : Runnable {
            override fun run() {
                if (System.currentTimeMillis() >= pausedUntil && !busy) {
                    p.index = (p.index + 1) % count
                    go(p.index)
                }
                ui.postDelayed(this, delay)
            }
        }
        mover = r
        ui.postDelayed(r, delay)
    }

    /** Desplazamiento lento hacia abajo; al llegar al final vuelve arriba. */
    private fun autoScroll(sc: ScrollView) {
        if (!catalog.visual.autoMove) return
        val stepPx = maxOf(1, (dp(2) / catalog.visual.speedFactor).toInt())
        var pauseTicks = 60
        val r = object : Runnable {
            override fun run() {
                val child = sc.getChildAt(0)
                if (child != null && System.currentTimeMillis() >= pausedUntil && !busy) {
                    val max = child.height - sc.height
                    if (max > 0) {
                        if (pauseTicks > 0) pauseTicks--
                        else if (sc.scrollY >= max) {
                            sc.smoothScrollTo(0, 0)
                            pauseTicks = 90
                        } else sc.scrollBy(0, stepPx)
                    }
                }
                ui.postDelayed(this, 33)
            }
        }
        mover = r
        ui.postDelayed(r, 1500)
    }

    // ---------------------------------------------------------------- tarjetas
    private fun imageBox(url: String, title: String, radius: Int): FrameLayout {
        val box = FrameLayout(this)
        box.background = rounded(mix(pal.surface, pal.text, 0.06f), radius)
        box.clipToOutline = true
        if (url.isNotBlank()) {
            // Fotos de producto con fondo blanco: se ven enteras sobre una tarjeta blanca
            box.background = rounded(Color.WHITE, radius)
            val img = ImageView(this)
            img.scaleType = ImageView.ScaleType.FIT_CENTER
            img.setPadding(dp(10), dp(10), dp(10), dp(10))
            Images.load(img, url, Machine.sync)
            box.addView(img, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        } else {
            box.addView(label(title.take(1).uppercase(), 72f, pal.muted, bold = true, center = true),
                FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
        }
        return box
    }

    private fun card(item: Item, big: Boolean): View = when (item) {
        is Item.P -> productCard(item.p, item.stock, big, item.lane)
        is Item.O -> offerCard(item.o, big)
    }

    private fun productCard(p: CProduct, stock: Int, big: Boolean, lane: CLane? = null): View {
        val inCart = laneInCart(p, lane)
        val soldOut = stock - inCart <= 0
        val c = LinearLayout(this)
        c.orientation = LinearLayout.VERTICAL
        c.background = rounded(pal.surface, 28)
        c.setPadding(dp(16), dp(16), dp(16), dp(20))
        val img = imageBox(p.imageUrl, p.name, 22)
        if (p.adultOnly) img.addView(pill("+18", Color.parseColor("#FF3B30"), Color.WHITE, 16f),
            FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.END).apply { setMargins(dp(10), dp(10), dp(10), dp(10)) })
        c.addView(img, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        c.addView(label(titleOf(p, lane), if (big) 32f else 22f, pal.text, bold = true).apply {
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
            setPadding(dp(4), dp(14), dp(4), 0)
        })
        val bottom = LinearLayout(this)
        bottom.orientation = LinearLayout.HORIZONTAL
        bottom.gravity = Gravity.CENTER_VERTICAL
        bottom.setPadding(dp(4), dp(10), 0, 0)
        bottom.addView(label(euros(p.price), if (big) 40f else 28f, pal.accent, bold = true), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        val action = when {
            soldOut -> pill("Agotado", mix(pal.surface, pal.text, 0.1f), pal.muted, 18f)
            catalog.visual.allowCart -> pill(if (inCart > 0) "$inCart" else "+", pal.button, pal.buttonText, if (inCart > 0) 24f else 30f)
            else -> pill("Comprar", pal.button, pal.buttonText, 20f)
        }
        bottom.addView(action, if (catalog.visual.allowCart && !soldOut) LinearLayout.LayoutParams(dp(64), dp(64)) else LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        c.addView(bottom)
        if (soldOut) c.alpha = 0.55f else {
            c.setOnClickListener { showDetail(p, stock, lane) }
            if (catalog.visual.allowCart) action.setOnClickListener { onProductTap(p, stock, lane) }
        }
        return c
    }

    private fun offerCard(o: COffer, big: Boolean): View {
        val regular = o.items.entries.sumOf { (pid, q) -> (catalog.product(pid)?.price ?: 0.0) * q }
        val c = LinearLayout(this)
        c.orientation = LinearLayout.VERTICAL
        c.background = rounded(pal.surface, 28)
        c.setPadding(dp(16), dp(16), dp(16), dp(20))
        val img = imageBox(o.imageUrl, o.name, 22)
        img.addView(pill("OFERTA", pal.accent, pal.background, 16f),
            FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.START).apply { setMargins(dp(10), dp(10), dp(10), dp(10)) })
        // pack con algun producto +18: misma etiqueta que en los productos
        if (o.items.keys.any { catalog.product(it)?.adultOnly == true })
            img.addView(pill("+18", Color.parseColor("#FF3B30"), Color.WHITE, 16f),
                FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.END).apply { setMargins(dp(10), dp(10), dp(10), dp(10)) })
        c.addView(img, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
        c.addView(label(o.name, if (big) 32f else 22f, pal.text, bold = true).apply {
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
            setPadding(dp(4), dp(14), dp(4), 0)
        })
        val bottom = LinearLayout(this)
        bottom.orientation = LinearLayout.HORIZONTAL
        bottom.gravity = Gravity.CENTER_VERTICAL
        bottom.setPadding(dp(4), dp(10), 0, 0)
        bottom.addView(label(euros(o.price), if (big) 40f else 28f, pal.accent, bold = true))
        if (big && regular > o.price + 0.001) bottom.addView(label(euros(regular), 22f, pal.muted).apply {
            paintFlags = paintFlags or Paint.STRIKE_THRU_TEXT_FLAG
            setPadding(dp(12), 0, 0, 0)
        })
        bottom.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        val inCart = packs[o.id] ?: 0
        val plus = if (catalog.visual.allowCart) pill(if (inCart > 0) "$inCart" else "+", pal.button, pal.buttonText, if (inCart > 0) 24f else 30f)
            else pill("Comprar", pal.button, pal.buttonText, 20f)
        bottom.addView(plus, if (catalog.visual.allowCart) LinearLayout.LayoutParams(dp(64), dp(64)) else LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        c.addView(bottom)
        c.setOnClickListener { addPack(o) }
        return c
    }

    private fun rowCard(item: Item): View {
        val (title, price, url, sub) = when (item) {
            is Item.P -> listOf(titleOf(item.p, item.lane), euros(item.p.price), item.p.imageUrl, if (item.p.adultOnly) "+18" else item.p.description)
            is Item.O -> listOf(item.o.name, euros(item.o.price), item.o.imageUrl, "Oferta")
        }
        val stockLeft = if (item is Item.P) item.stock - laneInCart(item.p, item.lane) else 1
        val r = LinearLayout(this)
        r.orientation = LinearLayout.HORIZONTAL
        r.gravity = Gravity.CENTER_VERTICAL
        r.background = rounded(pal.surface, 26)
        r.setPadding(dp(14), dp(14), dp(24), dp(14))
        r.addView(imageBox(url, title, 20), LinearLayout.LayoutParams(dp(190), MATCH_PARENT))
        val txt = LinearLayout(this)
        txt.orientation = LinearLayout.VERTICAL
        txt.setPadding(dp(22), 0, dp(12), 0)
        txt.addView(label(title, 26f, pal.text, bold = true).apply { maxLines = 2; ellipsize = TextUtils.TruncateAt.END })
        if (sub.isNotBlank()) txt.addView(label(sub, 18f, pal.muted).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END })
        txt.addView(label(price, 32f, pal.accent, bold = true).apply { setPadding(0, dp(6), 0, 0) })
        r.addView(txt, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        val action = when {
            stockLeft <= 0 -> pill("Agotado", mix(pal.surface, pal.text, 0.1f), pal.muted, 18f)
            item is Item.P && catalog.visual.allowCart -> pill("+", pal.button, pal.buttonText, 30f)
            else -> pill("Comprar", pal.button, pal.buttonText, 20f)
        }
        r.addView(action)
        if (stockLeft <= 0) r.alpha = 0.55f
        else r.setOnClickListener {
            when (item) {
                is Item.P -> showDetail(item.p, item.stock, item.lane)
                is Item.O -> addPack(item.o)
            }
        }
        return r
    }

    private fun thumb(item: Item): View {
        val (title, url) = when (item) {
            is Item.P -> titleOf(item.p, item.lane) to item.p.imageUrl
            is Item.O -> item.o.name to item.o.imageUrl
        }
        return imageBox(url, title, 20)
    }

    // ---------------------------------------------------------------- cesta
    /** Productos que caeran (un pack cuenta todos sus productos). */
    private fun cartCount() = cart.values.sum() + packMap().entries.sum { (o, n) -> o.items.values.sum() * n }

    private fun Iterable<Map.Entry<COffer, Int>>.sum(f: (Map.Entry<COffer, Int>) -> Int) = fold(0) { a, e -> a + f(e) }

    /** Meter un pack en la cesta (si hay stock para todo lo que ya hay mas el pack). */
    private fun addPack(o: COffer) {
        if (busy) return
        if (!catalog.visual.allowCart) {
            val units = o.items.flatMap { (pid, q) -> List(q) { pid } }.mapNotNull { catalog.product(it) }
                .filter { catalog.packLanes(it.id).isNotEmpty() }
            val before = prefsSnapshot()
            chooseAll(units) { picked ->
                prefs.clear(); before.forEach { (k, v) -> prefs[k] = v.toMutableList() }
                buy(emptyMap(), o, emptyMap(), picked.groupBy({ it.first }, { it.second }))
            }
            return
        }
        if (cartCount() + o.items.values.sum() > catalog.visual.maxCartItems) {
            toast("Máximo ${catalog.visual.maxCartItems} productos por compra")
            return
        }
        val units = o.items.flatMap { (pid, q) -> List(q) { pid } }
            .mapNotNull { pid -> catalog.product(pid) }
            .filter { catalog.packLanes(it.id).isNotEmpty() }
        val before = prefsSnapshot()
        chooseAll(units) {
            packs[o.id] = (packs[o.id] ?: 0) + 1
            if (!cartFits()) {
                packs[o.id] = packs[o.id]!! - 1
                if (packs[o.id]!! <= 0) packs.remove(o.id)
                prefs.clear(); before.forEach { (k, v) -> prefs[k] = v.toMutableList() }
                toast("No hay stock suficiente para este pack")
                return@chooseAll
            }
            showStore()
        }
    }

    /** "Sabores: Fresa, Mango" con lo elegido para ese producto. */
    private fun flavours(pid: Int): String? {
        val l = prefs[pid] ?: return null
        val names = l.map { ln -> if (ln == ANY_LANE) "Sorpresa" else catalog.lanes.firstOrNull { it.lane == ln }?.let { catalog.laneLabel(it) } ?: "?" }
        return if (names.isEmpty()) null else "Sabor: " + names.groupingBy { it }.eachCount().entries.joinToString(", ") { (n, c) -> if (c > 1) "$c × $n" else n }
    }

    private fun cartPrice() = es.primeplug.vending.core.priceAll(catalog, cart, packMap())

    private fun onProductTap(p: CProduct, stock: Int, fixed: CLane? = null) {
        if (busy) return
        // con tarjeta de sabor no se pregunta: ya se sabe el carril
        val pick: ((Int) -> Unit) -> Unit = { f -> if (fixed != null) f(fixed.lane) else chooseVariant(p, null, false, f) }
        if (!catalog.visual.allowCart) {
            pick { lane -> buy(mapOf(p.id to 1), null, emptyMap(), mapOf(p.id to listOf(lane))) }
            return
        }
        val inCart = cart[p.id] ?: 0
        val title = titleOf(p, fixed)
        when {
            laneInCart(p, fixed) >= stock -> toast("No quedan más unidades de $title")
            cartCount() >= catalog.visual.maxCartItems -> toast("Máximo ${catalog.visual.maxCartItems} productos por compra")
            else -> pick { lane ->
                val before = prefsSnapshot()
                if (catalog.variantLanes(p.id).isNotEmpty()) prefs.getOrPut(p.id) { mutableListOf() }.add(lane)
                cart[p.id] = inCart + 1
                if (!cartFits()) {
                    if (inCart == 0) cart.remove(p.id) else cart[p.id] = inCart
                    prefs.clear(); before.forEach { (k, v) -> prefs[k] = v.toMutableList() }
                    toast("No quedan más unidades de $title")
                } else showStore()
            }
        }
    }

    /**
     * Franja encima del pie: interruptor dia/noche a la izquierda y la cesta a la derecha
     * (boton con el numero, total y "Pagar" cuando hay algo dentro).
     */
    private fun strip(): View {
        val v = catalog.visual
        val bar = LinearLayout(this)
        bar.orientation = LinearLayout.HORIZONTAL
        bar.gravity = Gravity.CENTER_VERTICAL
        bar.background = rounded(pal.surface, 30)
        bar.setPadding(dp(24), dp(12), dp(14), dp(12))
        val txt = LinearLayout(this)
        txt.orientation = LinearLayout.VERTICAL
        bar.addView(txt, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        if (!v.allowCart) {
            txt.addView(label("Toca un producto para comprarlo", 20f, pal.muted))
            return bar
        }
        val n = cartCount()
        if (n == 0) {
            txt.addView(label("Tu cesta está vacía", 20f, pal.text, bold = true))
            txt.addView(label("Pulsa + para añadir productos", 17f, pal.muted))
        } else {
            val price = cartPrice()
            txt.addView(label("$n ${if (n == 1) "producto" else "productos"} · ${euros(price.total)}", 24f, pal.text, bold = true))
            if (price.savings > 0.001) txt.addView(label("Ahorras ${euros(price.savings)}", 17f, pal.accent, bold = true))
            else nextDiscountHint(n, price)?.let { txt.addView(label(it, 17f, pal.accent)) }
            txt.setOnClickListener { showCartSheet() }
        }
        val cb = CartButton(this, n, mix(pal.surface, pal.text, 0.08f), pal.text, pal.button, pal.buttonText)
        cb.setOnClickListener { if (n == 0) toast("Tu cesta está vacía. Pulsa + en un producto.") else showCartSheet() }
        bar.addView(cb, LinearLayout.LayoutParams(dp(70), dp(70)).apply { marginEnd = dp(if (n > 0) 12 else 0) })
        if (n > 0) {
            val pay = pill("Pagar", pal.button, pal.buttonText, 24f)
            pay.setPadding(dp(36), dp(18), dp(36), dp(18))
            pay.setOnClickListener { buy(cart.toMap(), null, packMap(), prefsSnapshot()) }
            bar.addView(pay)
        }
        return bar
    }

    private fun fmtPct(p: Double) = if (p % 1.0 == 0.0) p.toInt().toString() else p.toString().replace('.', ',')

    /** "Añade 1 más y ahorra un 10 %" (solo si no hay ya un descuento mayor). */
    private fun nextDiscountHint(n: Int, price: es.primeplug.vending.core.CartPrice): String? {
        val qd = catalog.qtyDiscount ?: return null
        val next = qd.tiers.filter { it.first > n && it.second > price.qtyPct }.minByOrNull { it.first } ?: return null
        if (next.first > catalog.visual.maxCartItems) return null
        val more = next.first - n
        return "Añade $more más y ahorra un ${fmtPct(next.second)} %"
    }

    // ---------------------------------------------------------------- detalle de producto
    private var detailLayer: FrameLayout? = null

    private fun closeDetail() {
        detailLayer?.let { root.removeView(it) }
        detailLayer = null
    }

    private fun showDetail(p: CProduct, stock: Int, fixed: CLane? = null) {
        closeDetail()
        val left = stock - laneInCart(p, fixed)
        var qty = 1
        val layer = FrameLayout(this)
        layer.setBackgroundColor(pal.background)
        layer.isClickable = true
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.setPadding(dp(32), dp(40), dp(32), dp(40))

        val back = pill("‹  Volver", pal.surface, pal.text, 22f)
        back.setOnClickListener { closeDetail() }
        col.addView(back, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))

        val img = imageBox(p.imageUrl, p.name, 36)
        img.setBackgroundColor(Color.WHITE)
        img.background = rounded(Color.WHITE, 36)
        (img.getChildAt(0) as? ImageView)?.apply {
            scaleType = ImageView.ScaleType.FIT_CENTER
            setPadding(dp(40), dp(40), dp(40), dp(40))
        }
        if (p.adultOnly) img.addView(pill("+18", Color.parseColor("#FF3B30"), Color.WHITE, 20f),
            FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.END).apply { setMargins(dp(16), dp(16), dp(16), dp(16)) })
        col.addView(img, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f).apply { topMargin = dp(24) })

        col.addView(label(titleOf(p, fixed), 48f, pal.text, bold = true).apply { setPadding(0, dp(28), 0, 0) })
        if (p.description.isNotBlank()) col.addView(label(p.description, 24f, pal.muted).apply { setPadding(0, dp(8), 0, 0) })
        val cat = catalog.categories.firstOrNull { it.id == p.categoryId }?.name
        if (cat != null) col.addView(label(cat.uppercase(), 16f, pal.accent, bold = true).apply { letterSpacing = 0.08f; setPadding(0, dp(12), 0, 0) })

        // sabores (si los hay)
        var chosen = fixed?.lane ?: ANY_LANE
        val vopts = variantsLeft(p.id)
        if (vopts.isNotEmpty() && fixed == null) {
            col.addView(label("Sabor", 18f, pal.muted, bold = true).apply { setPadding(0, dp(20), 0, dp(8)) })
            val chips = LinearLayout(this)
            chips.orientation = LinearLayout.HORIZONTAL
            val all = listOf<Pair<Int, String>>(ANY_LANE to "Sorpresa") + vopts.filter { it.second > 0 }.map { it.first.lane to catalog.laneLabel(it.first) }
            val views = mutableListOf<TextView>()
            fun paint() = views.forEachIndexed { i, v ->
                val sel = all[i].first == chosen
                v.background = rounded(if (sel) pal.button else pal.surface, 40)
                v.setTextColor(if (sel) pal.buttonText else pal.text)
            }
            for ((ln, name) in all) {
                val c = pill(name, pal.surface, pal.text, 22f)
                c.setPadding(dp(26), dp(16), dp(26), dp(16))
                c.setOnClickListener { chosen = ln; paint() }
                views.add(c)
                chips.addView(c, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { marginEnd = dp(10) })
            }
            paint()
            val hs = HorizontalScrollView(this)
            hs.isHorizontalScrollBarEnabled = false
            hs.addView(chips)
            col.addView(hs)
        }

        val row = LinearLayout(this)
        row.orientation = LinearLayout.HORIZONTAL
        row.gravity = Gravity.CENTER_VERTICAL
        row.setPadding(0, dp(28), 0, dp(28))
        row.addView(label(euros(p.price), 60f, pal.text, bold = true), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        val qtyView = label("1", 34f, pal.text, bold = true, center = true)
        if (catalog.visual.allowCart) {
            val minus = pill("−", pal.surface, pal.text, 34f)
            val plus = pill("+", pal.surface, pal.text, 34f)
            val maxQ = minOf(left, catalog.visual.maxCartItems - cartCount())
            minus.setOnClickListener { if (qty > 1) { qty--; qtyView.text = "$qty" } }
            plus.setOnClickListener { if (qty < maxQ) { qty++; qtyView.text = "$qty" } else toast("No puedes añadir más") }
            row.addView(minus, LinearLayout.LayoutParams(dp(88), dp(88)))
            row.addView(qtyView, LinearLayout.LayoutParams(dp(80), WRAP_CONTENT))
            row.addView(plus, LinearLayout.LayoutParams(dp(88), dp(88)))
        }
        col.addView(row)

        val btns = LinearLayout(this)
        btns.orientation = LinearLayout.HORIZONTAL
        if (left <= 0) {
            btns.addView(pill("Agotado", pal.surface, pal.muted, 26f).apply { setPadding(dp(30), dp(30), dp(30), dp(30)) },
                LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        } else {
            if (catalog.visual.allowCart) {
                val add = pill("Añadir a la cesta", pal.surface, pal.text, 26f)
                add.setPadding(dp(20), dp(30), dp(20), dp(30))
                add.setOnClickListener {
                    if (cartCount() + qty > catalog.visual.maxCartItems) {
                        toast("Máximo ${catalog.visual.maxCartItems} productos por compra")
                    } else {
                        val before = cart[p.id] ?: 0
                        val prefsBefore = prefsSnapshot()
                        cart[p.id] = before + qty
                        if (vopts.isNotEmpty()) repeat(qty) { prefs.getOrPut(p.id) { mutableListOf() }.add(chosen) }
                        if (!cartFits()) {
                            if (before == 0) cart.remove(p.id) else cart[p.id] = before
                            prefs.clear(); prefsBefore.forEach { (k, v) -> prefs[k] = v.toMutableList() }
                            toast("No hay tantas unidades de ese sabor")
                            return@setOnClickListener
                        }
                        closeDetail()
                        showStore()
                        toast("Añadido a la cesta")
                    }
                }
                btns.addView(add, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { marginEnd = dp(16) })
            }
            val buyNow = pill("Comprar ya", pal.button, pal.buttonText, 26f)
            buyNow.setPadding(dp(20), dp(30), dp(20), dp(30))
            buyNow.setOnClickListener {
                closeDetail()
                buy(mapOf(p.id to qty), null, emptyMap(), if (vopts.isNotEmpty()) mapOf(p.id to List(qty) { chosen }) else emptyMap())
            }
            btns.addView(buyNow, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        }
        col.addView(btns)
        layer.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        layer.alpha = 0f
        root.addView(layer, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        layer.animate().alpha(1f).setDuration(180).start()
        detailLayer = layer
    }

    /** Hoja con el contenido de la cesta: sumar, quitar de uno en uno o vaciar. */
    private var cartSheet: FrameLayout? = null

    private fun closeCartSheet() {
        cartSheet?.let { root.removeView(it) }
        cartSheet = null
    }

    private fun showCartSheet(animate: Boolean = true) {
        closeCartSheet()
        if (cartEmpty()) {
            showStore()
            return
        }
        val price = cartPrice()

        // Pantalla completa encima de la tienda
        val dim = FrameLayout(this)
        dim.setBackgroundColor(pal.background)
        dim.isClickable = true

        val sheet = LinearLayout(this)
        sheet.orientation = LinearLayout.VERTICAL
        sheet.setPadding(dp(32), dp(40), dp(32), dp(40))

        val head = LinearLayout(this)
        head.orientation = LinearLayout.HORIZONTAL
        head.gravity = Gravity.CENTER_VERTICAL
        val back = pill("‹  Seguir comprando", pal.surface, pal.text, 22f)
        back.setOnClickListener { closeCartSheet() }
        head.addView(back)
        head.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
        sheet.addView(head)
        val n = cartCount()
        sheet.addView(label("Tu cesta", 56f, pal.text, bold = true).apply { setPadding(0, dp(28), 0, 0) })
        sheet.addView(label("$n ${if (n == 1) "producto" else "productos"}", 22f, pal.muted).apply { setPadding(0, 0, 0, dp(8)) })

        val list = LinearLayout(this)
        list.orientation = LinearLayout.VERTICAL
        fun refresh() {
            showStore()
            showCartSheet(animate = false)
        }
        /** Prueba un cambio; si no hay stock para todo, lo deshace. */
        fun tryChange(change: () -> Unit, undo: () -> Unit) {
            change()
            if (!cartFits()) {
                undo()
                trimPrefs()
                toast("No hay más stock")
            } else refresh()
        }
        val canGrow = { extra: Int -> cartCount() + extra <= catalog.visual.maxCartItems }
        // packs
        for ((o, q) in packMap().entries.toList()) {
            val row = LinearLayout(this)
            row.orientation = LinearLayout.HORIZONTAL
            row.gravity = Gravity.CENTER_VERTICAL
            row.background = rounded(pal.surface, 24)
            row.setPadding(dp(14), dp(14), dp(18), dp(14))
            row.addView(imageBox(o.imageUrl.ifBlank { o.items.keys.firstNotNullOfOrNull { catalog.product(it)?.imageUrl } ?: "" }, o.name, 18),
                LinearLayout.LayoutParams(dp(110), dp(110)))
            val t = LinearLayout(this)
            t.orientation = LinearLayout.VERTICAL
            t.setPadding(dp(18), 0, dp(12), 0)
            t.addView(label(o.name, 24f, pal.text, bold = true).apply { maxLines = 2; ellipsize = TextUtils.TruncateAt.END })
            t.addView(label(o.items.entries.joinToString(" + ") { (pid, k) -> (if (k > 1) "$k × " else "") + (catalog.product(pid)?.name ?: "") },
                16f, pal.muted).apply { maxLines = 2; ellipsize = TextUtils.TruncateAt.END })
            t.addView(label(euros(o.price) + (if (q > 1) "  ·  $q × = ${euros(o.price * q)}" else ""), 20f, pal.accent, bold = true))
            o.items.keys.mapNotNull { flavours(it) }.takeIf { it.isNotEmpty() }?.let { t.addView(label(it.joinToString(" · "), 17f, pal.accent, bold = true)) }
            row.addView(t, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            val minus = pill("−", mix(pal.surface, pal.text, 0.08f), pal.text, 28f)
            minus.setOnClickListener {
                if (q > 1) packs[o.id] = q - 1 else packs.remove(o.id)
                trimPrefs()
                refresh()
            }
            row.addView(minus, LinearLayout.LayoutParams(dp(76), dp(76)))
            row.addView(label("$q", 28f, pal.text, bold = true, center = true), LinearLayout.LayoutParams(dp(60), WRAP_CONTENT))
            val ok = canGrow(o.items.values.sum())
            val plus = pill("+", if (ok) pal.button else mix(pal.surface, pal.text, 0.08f), if (ok) pal.buttonText else pal.muted, 28f)
            if (ok) plus.setOnClickListener {
                val units = o.items.flatMap { (pid, k) -> List(k) { pid } }.mapNotNull { catalog.product(it) }
                    .filter { catalog.packLanes(it.id).isNotEmpty() }
                chooseAll(units) { tryChange({ packs[o.id] = q + 1 }, { packs[o.id] = q }) }
            }
            row.addView(plus, LinearLayout.LayoutParams(dp(76), dp(76)))
            list.addView(row, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(14) })
        }
        for ((pid, q) in cart.entries.toList()) {
            val p = catalog.product(pid) ?: continue
            val row = LinearLayout(this)
            row.orientation = LinearLayout.HORIZONTAL
            row.gravity = Gravity.CENTER_VERTICAL
            row.background = rounded(pal.surface, 24)
            row.setPadding(dp(14), dp(14), dp(18), dp(14))
            row.addView(imageBox(p.imageUrl, p.name, 18), LinearLayout.LayoutParams(dp(110), dp(110)))
            val t = LinearLayout(this)
            t.orientation = LinearLayout.VERTICAL
            t.setPadding(dp(18), 0, dp(12), 0)
            t.addView(label(p.name, 24f, pal.text, bold = true).apply { maxLines = 2; ellipsize = TextUtils.TruncateAt.END })
            t.addView(label(euros(p.price) + (if (q > 1) "  ·  ${q} × = ${euros(p.price * q)}" else ""), 20f, pal.muted))
            flavours(pid)?.let { t.addView(label(it, 17f, pal.accent, bold = true)) }
            row.addView(t, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))

            val minus = pill("−", mix(pal.surface, pal.text, 0.08f), pal.text, 28f)
            minus.setOnClickListener {
                if (q > 1) cart[pid] = q - 1 else cart.remove(pid)
                trimPrefs()
                refresh()
            }
            row.addView(minus, LinearLayout.LayoutParams(dp(76), dp(76)))
            row.addView(label("$q", 28f, pal.text, bold = true, center = true), LinearLayout.LayoutParams(dp(60), WRAP_CONTENT))
            val canAdd = canGrow(1)
            val plus = pill("+", if (canAdd) pal.button else mix(pal.surface, pal.text, 0.08f), if (canAdd) pal.buttonText else pal.muted, 28f)
            if (canAdd) plus.setOnClickListener {
                chooseVariant(p, null) { lane ->
                    val had = catalog.variantLanes(pid).isNotEmpty()
                    tryChange({
                        cart[pid] = q + 1
                        if (had) prefs.getOrPut(pid) { mutableListOf() }.add(lane)
                    }, { cart[pid] = q })
                }
            }
            row.addView(plus, LinearLayout.LayoutParams(dp(76), dp(76)))
            list.addView(row, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(14) })
        }
        for ((o, k) in price.applied) {
            list.addView(label("✓ ${o.name} aplicado" + (if (k > 1) " × $k" else ""), 20f, pal.accent, bold = true).apply {
                setPadding(dp(6), dp(16), 0, 0)
            })
        }
        if (price.qtyPct > 0) list.addView(label("✓ −${fmtPct(price.qtyPct)} % por comprar $n productos", 20f, pal.accent, bold = true).apply {
            setPadding(dp(6), dp(16), 0, 0)
        })
        nextDiscountHint(n, price)?.let { list.addView(label(it, 18f, pal.muted).apply { setPadding(dp(6), dp(10), 0, 0) }) }
        val sc = ScrollView(this)
        sc.addView(list)
        sheet.addView(sc, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1f))

        val totalRow = LinearLayout(this)
        totalRow.orientation = LinearLayout.HORIZONTAL
        totalRow.gravity = Gravity.CENTER_VERTICAL
        totalRow.setPadding(0, dp(24), 0, dp(20))
        val tt = LinearLayout(this)
        tt.orientation = LinearLayout.VERTICAL
        tt.addView(label("Total", 20f, pal.muted))
        tt.addView(label(euros(price.total), 44f, pal.text, bold = true))
        if (price.savings > 0.001) tt.addView(label("Ahorras ${euros(price.savings)}", 20f, pal.accent, bold = true))
        totalRow.addView(tt, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        val empty = pill("Vaciar cesta", mix(pal.surface, pal.text, 0.08f), Color.parseColor("#FF3B30"), 20f)
        empty.setOnClickListener {
            clearCart()
            closeCartSheet()
            showStore()
        }
        totalRow.addView(empty)
        sheet.addView(totalRow)

        val pay = pill("Pagar ${euros(price.total)}", pal.button, pal.buttonText, 30f)
        pay.setPadding(dp(40), dp(28), dp(40), dp(28))
        pay.setOnClickListener {
            closeCartSheet()
            buy(cart.toMap(), null, packMap(), prefsSnapshot())
        }
        sheet.addView(pay, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        dim.addView(sheet, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        if (animate) {
            dim.alpha = 0f
            dim.translationX = dp(120).toFloat()
            dim.animate().alpha(1f).translationX(0f).setDuration(220).start()
        }
        root.addView(dim, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        cartSheet = dim
    }

    // ---------------------------------------------------------------- pie
    /** Pie: imagen a la izquierda, logo y texto en el centro, QR a la derecha. */
    private fun footer(): View {
        val v = catalog.visual
        val row = LinearLayout(this)
        row.orientation = LinearLayout.HORIZONTAL
        row.gravity = Gravity.CENTER_VERTICAL

        // izquierda: interruptor dia/noche (a mano y a buena altura) y, debajo, la imagen del pie
        val left = LinearLayout(this)
        left.orientation = LinearLayout.VERTICAL
        left.gravity = Gravity.CENTER_VERTICAL or Gravity.START
        if (v.allowNightToggle) {
            val t = DayNightSwitch(this, night)
            t.setOnClickListener {
                t.animateTo(!night) {
                    night = !night
                    showStore()
                }
            }
            left.addView(t, LinearLayout.LayoutParams(dp(120), dp(60)))
        }
        if (v.footerImageUrl.isNotBlank()) {
            val img = ImageView(this)
            img.scaleType = ImageView.ScaleType.FIT_START
            img.adjustViewBounds = true
            Images.load(img, v.footerImageUrl, Machine.sync, 600)
            left.addView(img, LinearLayout.LayoutParams(MATCH_PARENT, dp(48)).apply { topMargin = dp(8) })
        }
        row.addView(left, LinearLayout.LayoutParams(0, MATCH_PARENT, 1f))

        val mid = LinearLayout(this)
        mid.orientation = LinearLayout.VERTICAL
        mid.gravity = Gravity.CENTER
        val small = v.footerLogoUrl.ifBlank { v.logoUrl }
        if (small.isNotBlank()) {
            val logo = ImageView(this)
            logo.scaleType = ImageView.ScaleType.FIT_CENTER
            Images.load(logo, small, Machine.sync, 400)
            if (v.logoTint) logo.setColorFilter(pal.text, android.graphics.PorterDuff.Mode.SRC_IN)
            mid.addView(logo, LinearLayout.LayoutParams(dp(if (v.footerLogoUrl.isNotBlank()) 120 else 300), dp(64)))
        } else mid.addView(label("PRIMEPLUG", 30f, pal.text, bold = true, center = true))
        val sub = listOf(v.footer, v.instagram.trim().let { if (it.isBlank()) "" else "@" + it.removePrefix("@").substringAfterLast("instagram.com/").trimEnd('/') })
            .filter { it.isNotBlank() }.joinToString("  ·  ")
        if (sub.isNotBlank()) mid.addView(label(sub, 16f, pal.muted, center = true).apply { maxLines = 2; setPadding(0, dp(6), 0, 0) })
        row.addView(mid, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1.6f))

        val right = LinearLayout(this)
        right.orientation = LinearLayout.VERTICAL
        right.gravity = Gravity.END or Gravity.CENTER_VERTICAL
        if (v.reviews.isNotBlank()) {
            val qr = ImageView(this)
            qr.background = rounded(Color.WHITE, 12)
            qr.setPadding(dp(6), dp(6), dp(6), dp(6))
            Images.qr(v.reviews, dp(104), Color.BLACK, Color.WHITE)?.let { qr.setImageBitmap(it) }
            right.addView(qr, LinearLayout.LayoutParams(dp(110), dp(110)).apply { gravity = Gravity.END })
            if (v.qrLabel.isNotBlank()) right.addView(label(v.qrLabel, 14f, pal.muted, center = true).apply { gravity = Gravity.END })
        }
        // datos legales obligatorios (quien vende + direccion y telefono de reclamaciones), en catalan y castellano
        val legal = listOf(
            listOf(v.legalName, v.legalNif.let { if (it.isBlank()) "" else "NIF $it" }).filter { it.isNotBlank() }.joinToString(" · "),
            v.legalAddress,
            v.legalPhone.let { if (it.isBlank()) "" else "Reclamacions / Reclamaciones: $it" }
        ).filter { it.isNotBlank() }
        if (legal.isNotEmpty()) right.addView(label(legal.joinToString("\n"), 11f, pal.muted).apply {
            gravity = Gravity.END
            setPadding(0, dp(6), 0, 0)
        }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { gravity = Gravity.END })
        row.addView(right, LinearLayout.LayoutParams(0, MATCH_PARENT, 1f))
        return row
    }

    // ================================================================ compra
    private fun buy(
        items: Map<Int, Int>,
        offer: COffer?,
        withPacks: Map<COffer, Int> = emptyMap(),
        withPrefs: Map<Int, List<Int>> = emptyMap()
    ) {
        if (busy) return
        val built = buildLines(catalog, items, offer, withPacks, withPrefs)
        if (built == null) {
            toast("No hay stock suficiente")
            return
        }
        if (!Machine.ready()) {
            toast("Máquina no disponible en este momento. Inténtalo en unos minutos.")
            Machine.log.log("VENTA", "Rechazada: ${Machine.statusLine()}")
            return
        }
        val (lines, total) = built
        if (lines.any { it.adultOnly }) {
            if (Machine.store.config.idPort.isBlank()) {
                // sin lector de DNI: se pregunta
                AlertDialog.Builder(this)
                    .setTitle("Productos para mayores de 18 años")
                    .setMessage("Tu compra incluye productos solo para mayores de edad.\n¿Confirmas que tienes 18 años o más?")
                    .setPositiveButton("Sí, soy mayor de edad") { _, _ -> startOrder(lines, total) }
                    .setNegativeButton("No", null)
                    .show()
            } else showAgeCheck(lines, total)
        } else startOrder(lines, total)
    }

    // ---------------------------------------------------------------- verificacion de edad (lector de DNI)
    private var ageLayer: FrameLayout? = null
    private var ageTimeout: Runnable? = null

    private fun closeAgeCheck() {
        Machine.idReader.stop()
        ageTimeout?.let { ui.removeCallbacks(it) }
        ageTimeout = null
        ageLayer?.let { root.removeView(it) }
        ageLayer = null
    }

    /**
     * Pide pasar el DNI o pasaporte por el lector. Con la fecha de nacimiento de la MRZ calcula la edad.
     * No se guarda ni se envia ningun dato del documento.
     */
    private fun showAgeCheck(lines: List<OrderLine>, total: Double) {
        closeAgeCheck()
        val layer = FrameLayout(this)
        layer.background = neonBackground()
        layer.isClickable = true
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.gravity = Gravity.CENTER
        col.setPadding(dp(56), dp(56), dp(56), dp(56))
        val badge = label("+18", 44f, Color.WHITE, bold = true, center = true)
        badge.background = rounded(Color.parseColor("#FF3B30"), 60)
        col.addView(badge, LinearLayout.LayoutParams(dp(120), dp(120)).apply { gravity = Gravity.CENTER_HORIZONTAL })
        col.addView(label("Verifica tu edad", 58f, NEON_TEXT, bold = true, center = true).apply { setPadding(0, dp(28), 0, 0) })
        val mascot = artView("mascota_dni")
        col.addView(mascot, LinearLayout.LayoutParams(MATCH_PARENT, dp(420)).apply { topMargin = dp(20) })
        val pic = lineArt("dni")
        col.addView(pic, LinearLayout.LayoutParams(MATCH_PARENT, dp(300)).apply { topMargin = dp(12) })
        val msg = label("Gira tu DNI y pasa la PARTE DE ATRÁS por el lector", 32f, NEON_TEXT, bold = true, center = true)
        msg.setPadding(0, dp(24), 0, 0)
        col.addView(msg)
        col.addView(label("La cara de las letras <<<.  También vale el pasaporte (página de la foto).", 22f, NEON_SOFT, center = true)
            .apply { setPadding(0, dp(14), 0, 0) })
        val arrow = pic
        val anim = bob(mascot, 12, 1000)
        col.addView(label("No guardamos ningún dato de tu documento: solo comprobamos la edad", 18f, NEON_SOFT, center = true).apply { setPadding(0, dp(36), 0, 0) })
        val cancel = pill("Cancelar", pal.surface, pal.text, 26f)
        cancel.setPadding(dp(56), dp(22), dp(56), dp(22))
        cancel.setOnClickListener { anim.cancel(); closeAgeCheck() }
        col.addView(cancel, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(40) })
        layer.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        root.addView(layer, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        ageLayer = layer

        val t = Runnable {
            anim.cancel()
            closeAgeCheck()
            toast("Tiempo agotado. Vuelve a intentarlo cuando quieras.")
        }
        ageTimeout = t
        ui.postDelayed(t, 45_000)

        Machine.idReader.start(onRead = { r ->
            ui.post {
                if (ageLayer !== layer) return@post
                val today = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Europe/Madrid"))
                val age = es.primeplug.vending.protocol.Mrz.age(r.birthYmd, today)
                val expired = es.primeplug.vending.protocol.Mrz.expired(r.expiryYmd, today)
                when {
                    age < 18 -> {
                        Machine.log.log("DNI", "Verificación: menor de edad, venta bloqueada")
                        msg.text = "Lo sentimos: estos productos son solo para mayores de 18 años."
                        msg.setTextColor(NEON_PINK)
                        arrow.visibility = View.GONE
                        ui.postDelayed({ if (ageLayer === layer) { anim.cancel(); closeAgeCheck() } }, 4000)
                        Machine.idReader.stop()
                    }
                    expired && Machine.store.config.idRejectExpired -> {
                        msg.text = "Tu documento está caducado. Prueba con otro."
                    }
                    else -> {
                        Machine.log.log("DNI", "Verificación: mayor de edad")
                        anim.cancel()
                        closeAgeCheck()
                        startOrder(lines, total)
                    }
                }
            }
        }, onInvalid = {
            ui.post {
                if (ageLayer === layer) msg.text = "No se ha podido leer. ¿Es la parte de atrás? Pásalo otra vez, despacio."
            }
        }, onError = { e ->
            ui.post {
                if (ageLayer !== layer) return@post
                msg.text = "$e. Avisa al responsable de la máquina."
                msg.setTextColor(NEON_PINK)
            }
        })
        // lecturas que no se entienden: el lector manda algo pero no es una MRZ valida
    }

    private fun startOrder(lines: List<OrderLine>, total: Double) {
        val motor = Machine.motor
        val mdb = Machine.mdb
        if (busy || motor == null || mdb == null) return
        busy = true
        stopMover()
        showPayScreen(lines, total)
        val cfg = Machine.store.config
        val r = OrderRunner(motor, mdb, Machine.log, cfg.motorTimeoutS, cfg.requireDrop, cfg.payTimeoutS * 1000L, cfg.multiVend)
        r.onStage = { stage, i, n -> ui.post { onStage(stage, i, n) } }
        runner = r
        Thread({
            val outcome = try {
                r.run(lines, total)
            } catch (e: Exception) {
                Machine.log.log("VENTA", "Error inesperado: ${e.message}")
                OrderOutcome(SaleResult.UNAVAILABLE, lines.map { LineResult(it, SaleResult.UNAVAILABLE, false) })
            }
            ui.post { finishOrder(outcome) }
        }, "venta").start()
    }

    private var stageArt: ImageView? = null

    private fun showPayScreen(lines: List<OrderLine>, total: Double) {
        content.removeAllViews()
        content.background = neonBackground()
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.gravity = Gravity.CENTER
        col.setPadding(dp(56), dp(56), dp(56), dp(56))
        col.addView(label("Total", 26f, NEON_SOFT, center = true))
        col.addView(label(euros(total), 110f, NEON_TEXT, bold = true, center = true))
        val names = lines.groupBy { it.name }.map { (n, ls) -> (if (ls.size > 1) "${ls.size} × " else "") + n }
        col.addView(label(names.joinToString("\n"), 24f, NEON_SOFT, center = true).apply { setPadding(0, dp(8), 0, 0); maxLines = 4 })
        val pic = lineArt("pagar")
        stageArt = pic
        col.addView(pic, LinearLayout.LayoutParams(MATCH_PARENT, dp(330)).apply { topMargin = dp(48) })
        val stage = label("Acerca tu tarjeta o móvil al lector", 38f, NEON_TEXT, bold = true, center = true)
        stage.setPadding(0, dp(36), 0, 0)
        stageView = stage
        col.addView(stage)
        col.addView(label("Pago seguro con tarjeta, Apple Pay o Google Pay", 20f, NEON_SOFT, center = true).apply { setPadding(0, dp(12), 0, 0) })
        arrowAnim = bob(pic, 10, 1100)
        val cancel = pill("Cancelar", pal.surface, pal.text, 26f)
        cancel.setPadding(dp(56), dp(22), dp(56), dp(22))
        cancel.setOnClickListener {
            runner?.cancelRequested?.set(true)
            stageView?.text = "Cancelando..."
            cancel.isEnabled = false
        }
        cancelButton = cancel
        col.addView(cancel, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            topMargin = dp(56)
        })
        content.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    private fun onStage(stage: SaleStage, i: Int, n: Int) {
        if (stage == SaleStage.PROCESSING) {
            stageView?.text = "Procesando el pago…\nNo retires la tarjeta ni el móvil"
            cancelButton?.visibility = View.GONE
        }
        if (stage == SaleStage.DISPENSING) {
            stageView?.text = if (n > 1) "¡Pago aprobado!\nPreparando producto $i de $n…" else "¡Pago aprobado!\nPreparando tu producto…"
            if (i == 1) art("mascota_gracias")?.let { stageArt?.clearColorFilter(); stageArt?.setImageBitmap(it) } // la mascota "trabajando"
            cancelButton?.visibility = View.GONE
        }
    }

    private fun finishOrder(out: OrderOutcome) {
        try {
            for (l in out.lines) {
                val code = catalog.product(l.line.productId)?.code ?: ""
                Machine.store.recordLine(l.line.name, code, l.line.lane, l.line.price, l.result.name)
            }
        } catch (e: Exception) {
            Machine.log.log("VENTA", "No se pudo guardar la venta: ${e.message}")
        }
        arrowAnim?.cancel()
        arrowAnim = null
        val ref = shortRef()
        if (catalog.fromServer) {
            Machine.sync.recordOrder(out.lines, ref) // tambien los intentos fallidos, para verlos en la web
        } else {
            // modo sin web: stock en el panel local
            for (l in out.lines) {
                val p = Machine.store.products.firstOrNull { it.lane == l.line.lane } ?: continue
                if (l.result == SaleResult.OK) p.stock = maxOf(0, p.stock - 1)
                // si no cayo no se toca el stock (puede estar atascado)
            }
            Machine.store.saveProducts()
        }
        if (out.result == SaleResult.OK || out.result == SaleResult.DISPENSE_FAILED) clearCart()
        runner = null
        busy = false
        dirty = false
        catalog = Machine.catalog()
        showResult(out, ref)
    }

    /** Codigo corto y legible de la compra (sin 0/O ni 1/I para no confundir). */
    private fun shortRef(): String {
        val abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        val r = java.security.SecureRandom()
        return (1..6).map { abc[r.nextInt(abc.length)] }.joinToString("")
    }

    /** Enlace del QR para avisar de un problema (pagina publica de la web). */
    private fun reportUrl(ref: String?): String {
        val base = Machine.store.config.serverUrl.trimEnd('/')
        val m = if (catalog.machineId > 0) "m=${catalog.machineId}" else ""
        val r = ref?.let { "r=$it" } ?: ""
        val q = listOf(m, r).filter { it.isNotEmpty() }.joinToString("&")
        return "$base/reportar" + (if (q.isNotEmpty()) "?$q" else "")
    }

    /** QR + texto para avisar de un problema. */
    private fun reportBox(ref: String?, text: String, sizeDp: Int, dark: Boolean): View? =
        qrBox(reportUrl(ref), ref, text, sizeDp, dark)

    /** QR del tiquet de compra (comprobante: Codi de consum de Catalunya, art. 224-2). */
    private fun ticketBox(ref: String?, sizeDp: Int): View? {
        ref ?: return null
        val base = Machine.store.config.serverUrl.trimEnd('/')
        return qrBox("$base/ticket/$ref", null, "El teu tiquet\nTu ticket", sizeDp, false)
    }

    private fun qrBox(url: String, ref: String?, text: String, sizeDp: Int, dark: Boolean): View? {
        if (!catalog.fromServer) return null
        val px = dp(sizeDp)
        val bmp = Images.qr(url, px, Color.BLACK, Color.WHITE) ?: return null
        val box = LinearLayout(this)
        box.orientation = LinearLayout.HORIZONTAL
        box.gravity = Gravity.CENTER_VERTICAL
        box.setPadding(dp(18), dp(18), dp(26), dp(18))
        box.background = rounded(if (dark) Color.argb(200, 0, 0, 0) else pal.surface, 24)
        val img = ImageView(this)
        img.setImageBitmap(bmp)
        img.setBackgroundColor(Color.WHITE)
        img.setPadding(dp(8), dp(8), dp(8), dp(8))
        box.addView(img, LinearLayout.LayoutParams(px + dp(16), px + dp(16)))
        val t = LinearLayout(this)
        t.orientation = LinearLayout.VERTICAL
        t.setPadding(dp(20), 0, 0, 0)
        t.addView(label(text, 22f, if (dark) Color.WHITE else pal.text, bold = true))
        ref?.let { t.addView(label("Código: $it", 18f, if (dark) Color.argb(200, 255, 255, 255) else pal.muted).apply { setPadding(0, dp(6), 0, 0) }) }
        box.addView(t, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        return box
    }

    private fun showResult(out: OrderOutcome, ref: String? = null) {
        showingResult = true
        lastTouch = System.currentTimeMillis()
        val noCharge = "No se ha realizado ningún cargo"
        val refund = out.toRefund
        // con cobro por producto: lo que no cayo no se ha cobrado
        val notCharged = if (out.result == SaleResult.OK) out.lines.filter { it.result == SaleResult.DISPENSE_FAILED } else emptyList()
        val (title, sub) = when (out.result) {
            SaleResult.OK -> if (notCharged.isNotEmpty() && refund.isEmpty()) {
                "Recoge tus productos" to
                    "No cayó: ${notCharged.joinToString(", ") { it.line.name }}.\n" +
                    "Eso NO se te ha cobrado (${euros(notCharged.sumOf { it.line.price })} menos)."
            } else if (refund.isEmpty()) {
                (if (out.delivered > 1) "Recoge tus productos" else "Recoge tu producto") to "¡Gracias por tu compra!"
            } else {
                "Recoge tus productos" to
                    "No pudimos entregar: ${refund.joinToString(", ") { it.line.name }}.\n" +
                    "Te devolveremos ${euros(refund.sumOf { it.line.price })} a tu tarjeta en los próximos días."
            }
            SaleResult.DENIED -> "Pago no aprobado" to noCharge
            SaleResult.PAY_TIMEOUT -> "Tiempo agotado" to noCharge
            SaleResult.CANCELLED -> "Compra cancelada" to noCharge
            SaleResult.UNAVAILABLE -> "Máquina no disponible" to noCharge
            SaleResult.DISPENSE_FAILED -> "No se pudo entregar" to
                "No se te ha cobrado.\nSi ves una retención en tu banco,\ndesaparecerá sola en unos días."
            SaleResult.REFUND_PENDING -> "Recoge tus productos" to "Te devolveremos lo que no se pudo entregar."
        }
        val good = out.result == SaleResult.OK
        content.removeAllViews()
        content.background = neonBackground()
        val frame = FrameLayout(this)
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.gravity = Gravity.CENTER
        col.setPadding(dp(56), dp(56), dp(56), dp(56))
        if (good) {
            val clean = refund.isEmpty() && notCharged.isEmpty()
            col.addView(label(if (clean) "¡Gracias por" else "Recoge tus", 72f, NEON_TEXT, bold = true, center = true))
            col.addView(label(if (clean) "tu compra!" else "productos", 72f, NEON_TEXT, bold = true, center = true))
            col.addView(View(this), LinearLayout.LayoutParams(1, dp(16)))
            col.addView(label(if (clean) "Disfrútalo ✦" else sub, if (clean) 40f else 26f, if (clean) NEON_SOFT else NEON_TEXT, center = true))
            val m = artView("mascota_gracias")
            col.addView(m, LinearLayout.LayoutParams(MATCH_PARENT, dp(if (clean) 460 else 300)).apply { topMargin = dp(24) })
            arrowAnim = bob(m, 14, 1000)
            val tray = LinearLayout(this)
            tray.orientation = LinearLayout.HORIZONTAL
            tray.gravity = Gravity.CENTER
            tray.addView(lineArt("recoge"), LinearLayout.LayoutParams(dp(120), dp(120)))
            tray.addView(label(if (out.delivered > 1) "Recoge tus productos abajo" else "Recoge tu producto abajo", 28f, NEON_TEXT, bold = true)
                .apply { setPadding(dp(16), 0, 0, 0) })
            col.addView(tray, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(12) })
            // tiquet de compra (y, si algo fallo, el QR para avisar), uno al lado del otro
            val qrs = LinearLayout(this)
            qrs.orientation = LinearLayout.HORIZONTAL
            qrs.gravity = Gravity.CENTER
            ticketBox(ref, 120)?.let { qrs.addView(it) }
            if (!clean) reportBox(ref, "¿Algo no ha caído?\nEscanea y avísanos", 120, false)?.let {
                qrs.addView(it, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = dp(20) })
            }
            if (qrs.childCount > 0)
                col.addView(qrs, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(20) })
        } else {
            val icon = label("!", 96f, Color.WHITE, bold = true, center = true)
            icon.background = rounded(Color.parseColor("#FF3B30"), 90)
            col.addView(icon, LinearLayout.LayoutParams(dp(180), dp(180)).apply { gravity = Gravity.CENTER_HORIZONTAL })
            col.addView(label(title, 54f, NEON_TEXT, bold = true, center = true).apply { setPadding(0, dp(40), 0, 0) })
            col.addView(label(sub, 26f, NEON_SOFT, center = true).apply { setPadding(0, dp(20), 0, dp(40)) })
            if (out.result == SaleResult.DISPENSE_FAILED) reportBox(ref, "¿Algún problema?\nEscanea y avísanos", 170, false)?.let {
                col.addView(it, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { gravity = Gravity.CENTER_HORIZONTAL })
            }
        }
        val back = pill("Volver", pal.button, pal.buttonText, 26f)
        back.setPadding(dp(64), dp(22), dp(64), dp(22))
        back.setOnClickListener { content.background = null; showStore() }
        col.addView(back, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(36) })
        frame.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        content.addView(frame, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        val back8 = Runnable { if (!busy && content.childCount > 0 && content.getChildAt(0) === frame) { content.background = null; showStore() } }
        // si algo fallo, la pantalla se queda mas tiempo para que puedan escanear el QR
        val problem = refund.isNotEmpty() || notCharged.isNotEmpty() || out.result == SaleResult.DISPENSE_FAILED
        // 10 s en "gracias" para dar tiempo a escanear el tiquet
        ui.postDelayed(back8, if (problem) 20000 else if (good) 10000 else 8000)
    }

    // ================================================================ anuncios
    private fun showAds() {
        val ads = catalog.ads.filter { a ->
            a.fullScreen && a.url.isNotBlank() && (a.kind != "video" || Machine.sync.localMedia(a.url) != null)
        }
        if (ads.isEmpty()) return
        stopMover()
        stopBanner()
        val layer = FrameLayout(this)
        layer.setBackgroundColor(Color.BLACK)
        layer.isClickable = true
        layer.setOnClickListener { hideAds() }
        root.addView(layer, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        adsLayer = layer
        val hint = pill("Toca la pantalla para comprar", Color.argb(170, 0, 0, 0), Color.WHITE, 22f)
        hint.setPadding(dp(30), dp(16), dp(30), dp(16))
        layer.addView(hint, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = dp(60) })
        // salvapantallas: QR pequeno para avisar de un problema
        reportBox(null, "¿Algún problema?\nEscanéame", 90, true)?.let {
            layer.addView(it, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.END).apply { topMargin = dp(30); rightMargin = dp(30) })
        }
        playAd(ads, layer, hint)
    }

    private fun playAd(ads: List<CAd>, layer: FrameLayout, hint: View) {
        if (adsLayer !== layer) return
        val ad = ads[adIndex % ads.size]
        adIndex++
        val next = Runnable { playAd(ads, layer, hint) }
        val old = (0 until layer.childCount).map { layer.getChildAt(it) }.filter { it !== hint }
        val view: View
        if (ad.kind == "video") {
            val file = Machine.sync.localMedia(ad.url)
            val vv = VideoView(this)
            vv.setVideoURI(Uri.fromFile(file))
            vv.setOnPreparedListener { mp -> mp.setVolume(0f, 0f); vv.start() }
            vv.setOnCompletionListener { ui.post(next) }
            vv.setOnErrorListener { _, _, _ -> ui.postDelayed(next, 500); true }
            vv.setOnClickListener { hideAds() }
            view = FrameLayout(this).apply {
                addView(vv, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT, Gravity.CENTER))
                setOnClickListener { hideAds() }
            }
        } else {
            val img = ImageView(this)
            img.scaleType = ImageView.ScaleType.CENTER_CROP
            Images.load(img, ad.url, Machine.sync, 1920)
            img.setOnClickListener { hideAds() }
            view = img
            ui.postDelayed(next, ad.durationS.coerceIn(3, 120) * 1000L)
        }
        view.alpha = 0f
        layer.addView(view, layer.indexOfChild(hint), FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        view.animate().alpha(1f).setDuration(600).withEndAction { old.forEach { layer.removeView(it) } }.start()
    }

    private fun hideAds() {
        val layer = adsLayer ?: return
        adsLayer = null
        ui.removeCallbacksAndMessages(null)
        (0 until layer.childCount).forEach { i -> (layer.getChildAt(i) as? ViewGroup)?.let { g -> (0 until g.childCount).forEach { (g.getChildAt(it) as? VideoView)?.stopPlayback() } } }
        root.removeView(layer)
        lastTouch = System.currentTimeMillis()
        ui.post(idleCheck)
        if (dirty) {
            dirty = false
            catalog = Machine.catalog()
        }
        showStore()
    }

    // ================================================================ dibujos y fondo neon
    private val artCache = HashMap<String, android.graphics.Bitmap?>()

    /** Dibujos de assets/art (mascota, DNI, pago, bandeja). */
    private fun art(name: String): android.graphics.Bitmap? = artCache.getOrPut(name) {
        try { assets.open("art/$name.png").use { android.graphics.BitmapFactory.decodeStream(it) } } catch (e: Exception) { null }
    }

    private fun artView(name: String): ImageView = ImageView(this).apply {
        scaleType = ImageView.ScaleType.FIT_CENTER
        art(name)?.let { setImageBitmap(it) }
    }

    /** Fondo de las pantallas de pago, gracias y +18: el del tema elegido en la web (dia o noche). */
    private fun neonBackground() = android.graphics.drawable.ColorDrawable(pal.background)

    private val NEON_TEXT get() = pal.text
    private val NEON_SOFT get() = pal.muted
    private val NEON_PINK get() = pal.accent

    /** Dibujo de lineas pintado del color del texto del tema (blanco en oscuro, oscuro en claro). */
    private fun lineArt(name: String): ImageView = artView(name).apply {
        setColorFilter(pal.text, android.graphics.PorterDuff.Mode.SRC_IN)
    }

    /** Logo en vertical a la izquierda (como en las pantallas de "gracias"). */
    private fun verticalLogo(): View? {
        val url = catalog.visual.logoUrl.ifBlank { return null }
        val img = ImageView(this)
        img.scaleType = ImageView.ScaleType.FIT_CENTER
        Images.load(img, url, Machine.sync, 900)
        img.setColorFilter(pal.text, android.graphics.PorterDuff.Mode.SRC_IN)
        img.alpha = 0.92f
        img.rotation = -90f
        return img
    }

    private fun bob(v: View, amp: Int = 18, ms: Long = 900): ValueAnimator =
        ValueAnimator.ofFloat(0f, dp(amp).toFloat()).apply {
            duration = ms
            repeatMode = ValueAnimator.REVERSE
            repeatCount = ValueAnimator.INFINITE
            interpolator = android.view.animation.AccelerateDecelerateInterpolator()
            addUpdateListener { v.translationY = it.animatedValue as Float }
            start()
        }

    // ================================================================ utilidades
    private fun pill(text: String, bg: Int, fg: Int, sp: Float): TextView = label(text, sp, fg, bold = true, center = true).apply {
        background = rounded(bg, 40)
        setPadding(dp(24), dp(12), dp(24), dp(12))
        includeFontPadding = false
        typeface = Fonts.semibold(this@MainActivity)
    }

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()

    private fun mix(a: Int, b: Int, t: Float): Int = Color.rgb(
        (Color.red(a) + (Color.red(b) - Color.red(a)) * t).toInt(),
        (Color.green(a) + (Color.green(b) - Color.green(a)) * t).toInt(),
        (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * t).toInt()
    )

    // ================================================================ admin
    private fun onCornerTap() {
        if (busy) return
        val now = System.currentTimeMillis()
        if (now - cornerFirstTap > 4000) {
            cornerFirstTap = now
            cornerTaps = 0
        }
        cornerTaps++
        if (cornerTaps >= 5) {
            cornerTaps = 0
            askPin()
        }
    }

    private fun askPin() {
        val input = EditText(this)
        input.inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
        AlertDialog.Builder(this)
            .setTitle("PIN de administración")
            .setView(input)
            .setPositiveButton("Entrar") { _, _ ->
                if (input.text.toString() == Machine.store.config.adminPin) {
                    Machine.log.log("APP", "Entrada en administración")
                    startActivity(Intent(this, AdminActivity::class.java))
                } else {
                    Toast.makeText(this, "PIN incorrecto", Toast.LENGTH_SHORT).show()
                    Machine.log.log("APP", "PIN de administración incorrecto")
                }
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    companion object {
        private val ALL: Int? = null
        private const val OFFERS = -1
    }
}
