package es.primeplug.vending.ui

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import es.primeplug.vending.Machine
import es.primeplug.vending.core.SaleOutcome
import es.primeplug.vending.core.SaleResult
import es.primeplug.vending.core.SaleRunner
import es.primeplug.vending.core.SaleStage
import es.primeplug.vending.data.Product

/**
 * Pantalla de venta para el cliente.
 * Administracion: tocar 5 veces seguidas la esquina superior izquierda -> PIN.
 */
class MainActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private lateinit var content: FrameLayout
    private var statusView: TextView? = null
    private var stageView: TextView? = null
    private var cancelButton: Button? = null
    private var busy = false
    private var runner: SaleRunner? = null
    private var cornerTaps = 0
    private var cornerFirstTap = 0L

    private val backToCatalog = Runnable { if (!busy) showCatalog() }
    private val statusTick = object : Runnable {
        override fun run() {
            statusView?.text = Machine.statusLine()
            ui.postDelayed(this, 2000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val root = FrameLayout(this)
        root.setBackgroundColor(Colors.BG)
        content = FrameLayout(this)
        root.addView(content, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        // Zona invisible para entrar en administracion
        val corner = View(this)
        corner.setOnClickListener { onCornerTap() }
        root.addView(corner, FrameLayout.LayoutParams(dp(150), dp(150), Gravity.TOP or Gravity.START))
        setContentView(root)
        Machine.start()
        showCatalog()
    }

    override fun onResume() {
        super.onResume()
        hideSystemUi()
        ui.post(statusTick)
        if (!busy) showCatalog()
    }

    override fun onPause() {
        super.onPause()
        ui.removeCallbacks(statusTick)
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onBackPressed() {
        // Bloqueado: el cliente no debe salir de la app
    }

    // ------------------------------------------------------------ catalogo
    private fun showCatalog() {
        ui.removeCallbacks(backToCatalog)
        stageView = null
        cancelButton = null
        content.removeAllViews()

        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.setPadding(dp(32), dp(48), dp(32), dp(16))
        col.addView(label(Machine.store.config.title, 56f, Colors.FG, bold = true, center = true))
        col.addView(label("Toca un producto  ·  Pago con tarjeta o móvil", 22f, Colors.MUTED, center = true)
            .apply { setPadding(0, dp(8), 0, dp(28)) })

        val grid = GridLayout(this)
        grid.columnCount = 2
        val width = resources.displayMetrics.widthPixels - dp(64)
        val cardW = width / 2 - dp(16)
        val visible = Machine.store.products.filter { it.enabled }.sortedBy { it.lane }
        for (p in visible) {
            val lp = GridLayout.LayoutParams()
            lp.width = cardW
            lp.height = dp(320)
            lp.setMargins(dp(8), dp(8), dp(8), dp(8))
            grid.addView(productCard(p), lp)
        }
        if (visible.isEmpty()) {
            col.addView(label("No hay productos configurados", 26f, Colors.MUTED, center = true))
        }
        val scroll = ScrollView(this)
        scroll.addView(grid, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER_HORIZONTAL))
        col.addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))

        val status = label(Machine.statusLine(), 15f, Colors.MUTED, center = true)
        statusView = status
        col.addView(status)
        content.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    private fun productCard(p: Product): View {
        val soldOut = p.stock <= 0
        val card = LinearLayout(this)
        card.orientation = LinearLayout.VERTICAL
        card.gravity = Gravity.CENTER
        card.background = rounded(Colors.CARD)
        card.setPadding(dp(20), dp(20), dp(20), dp(20))
        card.addView(label(p.name, 26f, Colors.FG, bold = true, center = true))
        card.addView(label(euros(p.price), 40f, Colors.ACCENT, bold = true, center = true)
            .apply { setPadding(0, dp(16), 0, dp(12)) })
        val info = when {
            soldOut -> "AGOTADO"
            p.adultOnly -> "Solo mayores de 18"
            else -> " "
        }
        card.addView(label(info, 18f, if (soldOut) Colors.ERR else Colors.MUTED, center = true))
        if (soldOut) {
            card.alpha = 0.45f
        } else {
            card.setOnClickListener { onProductTap(p) }
        }
        return card
    }

    private fun onProductTap(p: Product) {
        if (busy) return
        if (!Machine.ready()) {
            Toast.makeText(this, "Máquina no disponible en este momento", Toast.LENGTH_LONG).show()
            Machine.log.log("VENTA", "Rechazada: ${Machine.statusLine()}")
            return
        }
        if (p.adultOnly) {
            AlertDialog.Builder(this)
                .setTitle("Producto para mayores de 18 años")
                .setMessage("¿Confirmas que eres mayor de edad?")
                .setPositiveButton("Sí, soy mayor de edad") { _, _ -> startSale(p) }
                .setNegativeButton("No", null)
                .show()
        } else {
            startSale(p)
        }
    }

    // ------------------------------------------------------------ venta
    private fun startSale(p: Product) {
        val motor = Machine.motor
        val mdb = Machine.mdb
        if (busy || motor == null || mdb == null) return
        busy = true
        showPayScreen(p)
        val cfg = Machine.store.config
        val r = SaleRunner(motor, mdb, Machine.log, cfg.motorTimeoutS, cfg.requireDrop, cfg.payTimeoutS * 1000L)
        r.onStage = { stage -> ui.post { onStage(stage) } }
        runner = r
        Thread({
            val outcome = try {
                r.run(p.lane, p.price)
            } catch (e: Exception) {
                Machine.log.log("VENTA", "Error inesperado: ${e.message}")
                SaleOutcome(SaleResult.UNAVAILABLE)
            }
            ui.post { finishSale(p, outcome) }
        }, "venta").start()
    }

    private fun showPayScreen(p: Product) {
        content.removeAllViews()
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.gravity = Gravity.CENTER
        col.setPadding(dp(48), dp(48), dp(48), dp(48))
        col.addView(label(euros(p.price), 96f, Colors.ACCENT, bold = true, center = true))
        col.addView(label(p.name, 32f, Colors.FG, center = true))
        val stage = label("Acerca tu tarjeta o móvil al lector", 30f, Colors.FG, center = true)
        stage.setPadding(0, dp(60), 0, dp(60))
        stageView = stage
        col.addView(stage)
        val cancel = bigButton("Cancelar") {
            runner?.cancelRequested?.set(true)
            stageView?.text = "Cancelando..."
            cancelButton?.isEnabled = false
        }
        cancelButton = cancel
        col.addView(cancel, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply {
            gravity = Gravity.CENTER_HORIZONTAL
        })
        content.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    private fun onStage(stage: SaleStage) {
        if (stage == SaleStage.DISPENSING) {
            stageView?.text = "Pago aprobado.\nPreparando tu producto..."
            cancelButton?.visibility = View.GONE
        }
    }

    private fun finishSale(p: Product, out: SaleOutcome) {
        val store = Machine.store
        try {
            store.recordSale(p, out.result)
        } catch (e: Exception) {
            Machine.log.log("VENTA", "No se pudo guardar la venta: ${e.message}")
        }
        if (out.result == SaleResult.OK) p.stock = maxOf(0, p.stock - 1)
        if (out.laneLooksEmpty) {
            p.stock = 0
            Machine.log.log("VENTA", "Carril ${p.lane} marcado como AGOTADO (el motor giró y no cayó nada)")
        }
        store.saveProducts()
        runner = null
        busy = false
        showResult(out.result)
    }

    private fun showResult(r: SaleResult) {
        val noCharge = "No se ha realizado ningún cargo"
        val (title, sub) = when (r) {
            SaleResult.OK -> "Recoge tu producto" to "¡Gracias por tu compra!"
            SaleResult.DENIED -> "Pago no aprobado" to noCharge
            SaleResult.PAY_TIMEOUT -> "Tiempo agotado" to noCharge
            SaleResult.CANCELLED -> "Compra cancelada" to noCharge
            SaleResult.UNAVAILABLE -> "Máquina no disponible" to noCharge
            SaleResult.DISPENSE_FAILED -> "No se pudo entregar" to
                "No se te ha cobrado.\nSi ves una retención en tu banco,\ndesaparecerá sola en unos días."
        }
        content.removeAllViews()
        val col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.gravity = Gravity.CENTER
        col.setPadding(dp(48), dp(48), dp(48), dp(48))
        col.addView(label(title, 56f, if (r == SaleResult.OK) Colors.OK else Colors.ERR, bold = true, center = true))
        col.addView(label(sub, 26f, Colors.FG, center = true).apply { setPadding(0, dp(24), 0, dp(48)) })
        col.addView(bigButton("Volver") { showCatalog() },
            LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { gravity = Gravity.CENTER_HORIZONTAL })
        content.addView(col, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        ui.postDelayed(backToCatalog, 8000)
    }

    // ------------------------------------------------------------ admin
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
}
