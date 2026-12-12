package es.primeplug.vending.ui

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import es.primeplug.vending.Machine
import es.primeplug.vending.data.Product
import es.primeplug.vending.protocol.Leds
import es.primeplug.vending.protocol.Motor
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Administracion: estado, productos (rellenar, probar carril, editar), ajustes,
 * registro y salida a la app del fabricante.
 */
class AdminActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private lateinit var col: LinearLayout
    private var status: TextView? = null
    private var webStatus: TextView? = null
    private val tick = object : Runnable {
        override fun run() {
            status?.text = Machine.statusLine()
            webStatus?.text = webStatusText()
            ui.postDelayed(this, 2000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val scroll = ScrollView(this)
        col = LinearLayout(this)
        col.orientation = LinearLayout.VERTICAL
        col.setPadding(dp(32), dp(32), dp(32), dp(64))
        scroll.addView(col)
        setContentView(scroll)
        render()
    }

    override fun onResume() {
        super.onResume()
        ui.post(tick)
    }

    override fun onPause() {
        super.onPause()
        ui.removeCallbacks(tick)
    }

    private fun title(s: String) = TextView(this).apply {
        text = s
        textSize = 26f
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(Color.BLACK)
        setPadding(0, dp(28), 0, dp(10))
    }

    private fun text(s: String, sp: Float = 18f) = TextView(this).apply {
        text = s
        textSize = sp
        setTextColor(Color.DKGRAY)
    }

    private fun button(s: String, onClick: () -> Unit) = Button(this).apply {
        text = s
        textSize = 18f
        isAllCaps = false
        setOnClickListener { onClick() }
    }

    private fun row(vararg views: View): LinearLayout {
        val r = LinearLayout(this)
        r.orientation = LinearLayout.HORIZONTAL
        for (v in views) r.addView(v, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { marginEnd = dp(8) })
        return r
    }

    private fun render() {
        col.removeAllViews()
        col.addView(title("Administración"))
        val st = text(Machine.statusLine(), 20f)
        status = st
        col.addView(st)
        val (n, total) = Machine.store.todaySummary()
        col.addView(text("Ventas de hoy: $n  ·  ${euros(total)}", 20f))

        col.addView(row(
            button("Volver a la venta") { finish() },
            button("Iniciar lector Nayax") {
                val m = Machine.mdb
                if (m == null) toast("Nayax no conectado") else {
                    Thread { m.initReader() }.start()
                    toast("Enviando secuencia de inicio...")
                }
            }
        ))
        col.addView(row(
            button("Reconectar puertos") { Machine.restart(); toast("Reconectando...") },
            button("Ver registro") { showLog() }
        ))
        col.addView(row(
            button("Ajustes") { editConfig() },
            button("Ajustes de Android") { openAndroidSettings() }
        ))
        // Solo si la app del fabricante sigue activada (si esta desactivada, este boton volvia aqui)
        if (packageManager.getLaunchIntentForPackage(Machine.MANUFACTURER_PACKAGE) != null) {
            col.addView(row(button("Volver a la app del fabricante") { exitToManufacturer() }))
        }

        // ---- web
        col.addView(title("Conexión con la web"))
        val ws = text(webStatusText(), 18f)
        webStatus = ws
        col.addView(ws)
        col.addView(row(
            button("Sincronizar ahora") {
                if (!Machine.sync.configured) toast("Primero pon la clave de la máquina") else {
                    Machine.sync.requestSync()
                    toast("Sincronizando...")
                    ui.postDelayed({ render() }, 4000)
                }
            },
            button("Configurar conexión") { editConnection() }
        ))

        // ---- luces
        col.addView(title("Luces"))
        col.addView(text("Puerto ${Machine.store.config.ledPort.ifBlank { "(desactivado)" }}  ·  " +
            (if (Machine.sync.configured) "Ahora: ${Machine.leds.lastState}. Se cambian desde la web (Máquinas → Luces)."
            else "Conecta la máquina a la web para controlarlas desde allí.")))
        col.addView(row(
            button("Apagar") { Machine.leds.sendNow(Leds.OFF, "apagar"); toast("Apagando luces") },
            button("Encender") { Machine.leds.sendNow(Leds.on("arcoiris", 100), "encender arcoíris"); toast("Encendiendo luces") },
            button("Aplicar lo de la web") { Machine.leds.refresh(force = true); toast("Aplicando la configuración de la web") }
        ))

        // ---- carriles
        val cat = Machine.catalog()
        if (cat.fromServer) {
            col.addView(title("Carriles (de la web)"))
            col.addView(text("Los productos, precios y stock se cambian en la web (Stock). Aquí puedes probar cada carril."))
            for (l in cat.lanes.sortedBy { it.lane }) {
                val box = LinearLayout(this)
                box.orientation = LinearLayout.VERTICAL
                box.setPadding(0, dp(12), 0, dp(12))
                box.addView(TextView(this).apply {
                    text = "Carril ${l.lane}  ·  ${l.product.name}  ·  ${euros(l.product.price)}  ·  stock ${l.stock}/${l.capacity}" +
                        (if (l.product.adultOnly) "  +18" else "") + (if (!l.enabled) "  APAGADO" else "")
                    textSize = 19f
                    setTextColor(if (l.stock <= 0 || !l.enabled) Color.RED else Color.BLACK)
                })
                box.addView(row(button("Probar carril ${l.lane}") { testLane(l.lane) }))
                col.addView(box)
            }
            if (cat.lanes.isEmpty()) col.addView(text("La web aún no tiene productos asignados a carriles."))
        } else {
            col.addView(title("Productos y carriles (modo sin web)"))
            col.addView(text("Los productos con stock 0 salen como AGOTADO. Pulsa \"Rellenar\" al reponer."))
            for (p in Machine.store.products.sortedBy { it.lane }) col.addView(productRow(p))
            col.addView(button("+ Añadir producto") { editProduct(null) })
        }
    }

    private fun webStatusText(): String {
        val s = Machine.sync
        if (!s.configured) return "Sin conectar: falta la clave de la máquina (está en la web, Máquinas → tu máquina)."
        val f = SimpleDateFormat("dd/MM HH:mm", Locale.ROOT)
        val last = if (s.lastSyncOk > 0) f.format(Date(s.lastSyncOk)) else "nunca"
        val err = if (s.lastError.isNotBlank()) "\nÚltimo error: ${s.lastError}" else ""
        return "Última sincronización: $last  ·  Ventas pendientes de subir: ${s.pendingCount()}$err"
    }

    private fun editConnection() {
        val c = Machine.store.config
        val form = LinearLayout(this)
        form.orientation = LinearLayout.VERTICAL
        form.setPadding(dp(24), dp(8), dp(24), dp(8))
        val fUrl = field(form, "Dirección de la web", c.serverUrl, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        val fTok = field(form, "Clave de la máquina (Máquinas → Conexión de la app)", c.deviceToken, InputType.TYPE_CLASS_TEXT)
        AlertDialog.Builder(this)
            .setTitle("Conexión con la web")
            .setView(form)
            .setPositiveButton("Guardar y sincronizar") { _, _ ->
                c.serverUrl = fUrl.text.toString().trim().trimEnd('/').ifEmpty { c.serverUrl }
                c.deviceToken = fTok.text.toString().trim().replace(" ", "").replace("\n", "")
                Machine.store.saveConfig()
                Machine.log.log("ADMIN", "Conexión con la web guardada (${c.serverUrl})")
                Machine.sync.requestSync()
                toast("Guardado. Sincronizando...")
                ui.postDelayed({ render() }, 4000)
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun productRow(p: Product): View {
        val box = LinearLayout(this)
        box.orientation = LinearLayout.VERTICAL
        box.setPadding(0, dp(14), 0, dp(14))
        val flags = buildList {
            if (p.adultOnly) add("+18")
            if (!p.enabled) add("OCULTO")
        }.joinToString("  ")
        box.addView(TextView(this).apply {
            text = "Carril ${p.lane}  ·  ${p.name}  ·  ${euros(p.price)}  ·  stock ${p.stock}/${p.capacity}  $flags"
            textSize = 19f
            setTextColor(if (p.stock <= 0) Color.RED else Color.BLACK)
        })
        box.addView(row(
            button("Rellenar (${p.capacity})") {
                p.stock = p.capacity
                Machine.store.saveProducts()
                Machine.log.log("ADMIN", "Carril ${p.lane} rellenado a ${p.capacity}")
                render()
            },
            button("Probar carril") { testLane(p.lane) },
            button("Editar") { editProduct(p) }
        ))
        return box
    }

    private fun testLane(lane: Int) {
        AlertDialog.Builder(this)
            .setTitle("Probar carril $lane")
            .setMessage("Se moverá el motor del carril $lane SIN cobrar. ¿Seguro?")
            .setPositiveButton("Mover motor") { _, _ ->
                val m = Machine.motor
                if (m == null || !Machine.motorAlive()) {
                    toast("La placa de motores no responde")
                } else {
                    val tray = Motor.laneToTray(lane)
                    Machine.log.log("ADMIN", "Prueba de carril $lane (bandeja $tray)")
                    m.send(Motor.buildDeliver(tray, Machine.store.config.motorTimeoutS))
                    toast("Orden enviada. El resultado (caída) sale en el registro.")
                }
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun field(form: LinearLayout, label: String, value: String, type: Int): EditText {
        form.addView(text(label, 15f))
        val e = EditText(this)
        e.setText(value)
        e.inputType = type
        form.addView(e)
        return e
    }

    private fun editProduct(existing: Product?) {
        val p = existing ?: Product("", "", 0.0, 101, 0, 10, false)
        val form = LinearLayout(this)
        form.orientation = LinearLayout.VERTICAL
        form.setPadding(dp(24), dp(8), dp(24), dp(8))
        val num = InputType.TYPE_CLASS_NUMBER
        val dec = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
        val txt = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        val fName = field(form, "Nombre", p.name, txt)
        val fCode = field(form, "Código", p.code, txt)
        val fPrice = field(form, "Precio (€)", if (existing == null) "" else p.price.toString(), dec)
        val fLane = field(form, "Carril (101..510)", p.lane.toString(), num)
        val fStock = field(form, "Stock actual", p.stock.toString(), num)
        val fCap = field(form, "Capacidad del carril", p.capacity.toString(), num)
        val cAdult = CheckBox(this).apply { text = "Solo mayores de 18"; isChecked = p.adultOnly }
        val cOn = CheckBox(this).apply { text = "Visible en la pantalla de venta"; isChecked = p.enabled }
        form.addView(cAdult)
        form.addView(cOn)
        val scroll = ScrollView(this)
        scroll.addView(form)

        val b = AlertDialog.Builder(this)
            .setTitle(if (existing == null) "Nuevo producto" else "Editar producto")
            .setView(scroll)
            .setPositiveButton("Guardar") { _, _ ->
                try {
                    val lane = fLane.text.toString().trim().toInt()
                    Motor.laneToTray(lane) // valida el carril
                    val price = fPrice.text.toString().trim().replace(",", ".").toDouble()
                    require(price > 0) { "El precio debe ser mayor que 0" }
                    val name = fName.text.toString().trim()
                    require(name.isNotEmpty()) { "Falta el nombre" }
                    p.name = name
                    p.code = fCode.text.toString().trim()
                    p.price = price
                    p.lane = lane
                    p.capacity = fCap.text.toString().trim().toIntOrNull() ?: p.capacity
                    p.stock = (fStock.text.toString().trim().toIntOrNull() ?: p.stock).coerceIn(0, p.capacity)
                    p.adultOnly = cAdult.isChecked
                    p.enabled = cOn.isChecked
                    if (existing == null) Machine.store.products.add(p)
                    Machine.store.saveProducts()
                    Machine.log.log("ADMIN", "Producto guardado: carril ${p.lane} ${p.name} ${p.price}")
                    render()
                } catch (e: Exception) {
                    toast("No guardado: ${e.message}")
                }
            }
            .setNegativeButton("Cancelar", null)
        if (existing != null) {
            b.setNeutralButton("Borrar") { _, _ ->
                AlertDialog.Builder(this)
                    .setMessage("¿Borrar \"${existing.name}\"?")
                    .setPositiveButton("Borrar") { _, _ ->
                        Machine.store.products.remove(existing)
                        Machine.store.saveProducts()
                        Machine.log.log("ADMIN", "Producto borrado: ${existing.name}")
                        render()
                    }
                    .setNegativeButton("No", null)
                    .show()
            }
        }
        b.show()
    }

    private fun editConfig() {
        val c = Machine.store.config
        val form = LinearLayout(this)
        form.orientation = LinearLayout.VERTICAL
        form.setPadding(dp(24), dp(8), dp(24), dp(8))
        val txt = InputType.TYPE_CLASS_TEXT
        val num = InputType.TYPE_CLASS_NUMBER
        val fTitle = field(form, "Título en pantalla", c.title, txt)
        val fMotor = field(form, "Puerto motores", c.motorPort, txt)
        val fMdb = field(form, "Puerto Nayax", c.mdbPort, txt)
        val fPay = field(form, "Segundos para pagar", c.payTimeoutS.toString(), num)
        val fPin = field(form, "PIN de administración", c.adminPin, num)
        val fLed = field(form, "Puerto luces (vacío = no tocarlas)", c.ledPort, txt)
        val fDni = field(form, "Puerto lector DNI (vacío = preguntar la edad)", c.idPort, txt)
        val cAuto = CheckBox(this).apply {
            text = "Abrir esta app al encender la máquina"
            isChecked = c.autoStart
        }
        form.addView(cAuto)
        val cExp = CheckBox(this).apply {
            text = "No aceptar DNI o pasaporte caducado"
            isChecked = c.idRejectExpired
        }
        form.addView(cExp)
        val cDrop = CheckBox(this).apply {
            text = "Cobrar solo si el sensor confirma la caída (recomendado)"
            isChecked = c.requireDrop
        }
        form.addView(cDrop)
        val cMulti = CheckBox(this).apply {
            text = "Cobrar cada producto al caer (multi-vend; activar antes Multi-Vend en Nayax)"
            isChecked = c.multiVend
        }
        form.addView(cMulti)
        val scroll = ScrollView(this)
        scroll.addView(form)
        AlertDialog.Builder(this)
            .setTitle("Ajustes")
            .setView(scroll)
            .setPositiveButton("Guardar y reconectar") { _, _ ->
                c.title = fTitle.text.toString().trim().ifEmpty { c.title }
                c.motorPort = fMotor.text.toString().trim().ifEmpty { c.motorPort }
                c.mdbPort = fMdb.text.toString().trim().ifEmpty { c.mdbPort }
                c.payTimeoutS = (fPay.text.toString().trim().toIntOrNull() ?: c.payTimeoutS).coerceIn(15, 180)
                val pin = fPin.text.toString().trim()
                if (pin.length >= 4) c.adminPin = pin else toast("El PIN debe tener 4 cifras o más; no se ha cambiado")
                c.requireDrop = cDrop.isChecked
                c.ledPort = fLed.text.toString().trim()
                c.autoStart = cAuto.isChecked
                c.idPort = fDni.text.toString().trim()
                c.idRejectExpired = cExp.isChecked
                c.multiVend = cMulti.isChecked
                Machine.store.saveConfig()
                Machine.log.log("ADMIN", "Ajustes guardados")
                Machine.restart()
                render()
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun showLog() {
        val tv = TextView(this)
        tv.text = Machine.log.recent().takeLast(300).joinToString("\n")
        tv.textSize = 12f
        tv.typeface = Typeface.MONOSPACE
        tv.setPadding(dp(16), dp(16), dp(16), dp(16))
        val scroll = ScrollView(this)
        scroll.addView(tv)
        scroll.post { scroll.fullScroll(View.FOCUS_DOWN) }
        AlertDialog.Builder(this)
            .setTitle("Registro (${Machine.dataDir.absolutePath}/logs)")
            .setView(scroll)
            .setPositiveButton("Cerrar", null)
            .show()
    }

    /** Cierra nuestros puertos y abre la app del fabricante, que vuelve a funcionar como siempre. */
    private fun exitToManufacturer() {
        AlertDialog.Builder(this)
            .setTitle("Volver a la app del fabricante")
            .setMessage("Se cerrará esta app y se abrirá la del fabricante. La próxima vez que se encienda la máquina volverá a abrirse esta.")
            .setPositiveButton("Sí") { _, _ ->
                Machine.manufacturerRequested = true
                Machine.stop()
                val intent = packageManager.getLaunchIntentForPackage(Machine.MANUFACTURER_PACKAGE)
                if (intent != null) startActivity(intent) else toast("No encuentro la app del fabricante")
                finishAffinity()
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    /** Ajustes del sistema (wifi, depuracion inalambrica...). Para volver: boton de inicio, abre esta app. */
    private fun openAndroidSettings() {
        try {
            startActivity(android.content.Intent(android.provider.Settings.ACTION_SETTINGS).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            toast("No se pueden abrir los ajustes")
        }
    }

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()
}
