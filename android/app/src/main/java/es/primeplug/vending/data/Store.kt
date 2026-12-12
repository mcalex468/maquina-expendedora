package es.primeplug.vending.data

import es.primeplug.vending.core.Logger
import es.primeplug.vending.core.SaleResult
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class Product(
    var code: String,
    var name: String,
    var price: Double,
    var lane: Int,
    var stock: Int,
    var capacity: Int,
    var adultOnly: Boolean,
    var enabled: Boolean = true
)

data class Config(
    var motorPort: String = "/dev/ttyS5",
    var mdbPort: String = "/dev/ttyS9",
    var baud: Int = 9600,
    var adminPin: String = "1234",
    var title: String = "PRIMEPLUG",
    var motorTimeoutS: Int = 10,
    var requireDrop: Boolean = true,
    var payTimeoutS: Int = 60,
    /** Web de gestion (panel) y clave de esta maquina (Maquinas -> Conexion de la app). */
    var serverUrl: String = "https://primeplug-panel.vercel.app",
    var deviceToken: String = "",
    /** Tira LED (controlador TongLai). Probado: /dev/ttyS0 a 9600. Vacio = no tocar las luces. */
    var ledPort: String = "/dev/ttyS0",
    /** Abrir esta app al encender la maquina. */
    var autoStart: Boolean = true,
    /** Lector de DNI ZD6800R (115200). Vacio = no hay lector: se pregunta si es mayor de edad. */
    var idPort: String = "/dev/ttyS3",
    /** No aceptar documentos caducados. */
    var idRejectExpired: Boolean = false,
    /**
     * Cobro por producto (MDB multi-vend): en una compra de varios productos se cobra cada uno al caer,
     * con un solo toque de tarjeta. Si uno no cae, ese no se cobra. Requiere "Multi-Vend" activado en Nayax.
     */
    var multiVend: Boolean = false
)

/**
 * Productos, ajustes y ventas guardados en la carpeta de la app
 * (/sdcard/Android/data/es.primeplug.vending/files/). Mismo formato que mvp_venta.py.
 * Cuando exista el panel web, esto se sincronizara con el servidor.
 */
class Store(private val dir: File) {
    private val productsFile = File(dir, "productos.json")
    private val configFile = File(dir, "config.json")
    private val salesFile = File(dir, "ventas.csv")

    val config: Config = loadConfig()
    val products: MutableList<Product> = loadProducts()

    // ---------------- productos
    private fun defaults() = mutableListOf(
        Product("206", "Pack Palitos + Pulpos", 5.00, 101, 0, 10, false),
        Product("205", "Pack Alcoholimetro + Pulpos", 20.00, 102, 0, 10, false),
        Product("204", "Pack 3 Oxbar 1200", 35.00, 103, 0, 10, true),
        Product("203", "Pack 2 Oxbar 1200", 24.00, 104, 0, 10, true),
        Product("000", "Producto de prueba", 1.00, 105, 0, 10, false)
    )

    private fun loadProducts(): MutableList<Product> {
        if (!productsFile.exists()) return defaults().also { writeProducts(it) }
        return try {
            val arr = JSONArray(productsFile.readText())
            MutableList(arr.length()) { i ->
                val o = arr.getJSONObject(i)
                Product(
                    code = o.optString("codigo"),
                    name = o.optString("nombre"),
                    price = o.optDouble("precio", 0.0),
                    lane = o.optInt("carril"),
                    stock = o.optInt("stock"),
                    capacity = o.optInt("capacidad", 10),
                    adultOnly = o.optBoolean("mayor_edad"),
                    enabled = o.optBoolean("activo", true)
                )
            }
        } catch (e: Exception) {
            defaults()
        }
    }

    @Synchronized
    fun saveProducts() = writeProducts(products)

    private fun writeProducts(list: List<Product>) {
        val arr = JSONArray()
        for (p in list) {
            arr.put(JSONObject()
                .put("codigo", p.code).put("nombre", p.name).put("precio", p.price)
                .put("carril", p.lane).put("stock", p.stock).put("capacidad", p.capacity)
                .put("mayor_edad", p.adultOnly).put("activo", p.enabled))
        }
        atomicWrite(productsFile, arr.toString(2))
    }

    // ---------------- ajustes
    private fun loadConfig(): Config {
        val c = Config()
        if (!configFile.exists()) return c.also { writeConfig(it) }
        try {
            val o = JSONObject(configFile.readText())
            c.motorPort = o.optString("puerto_motores", c.motorPort)
            c.mdbPort = o.optString("puerto_nayax", c.mdbPort)
            c.baud = o.optInt("baudios", c.baud)
            c.adminPin = o.optString("pin_admin", c.adminPin)
            c.title = o.optString("titulo", c.title)
            c.motorTimeoutS = o.optInt("timeout_motor", c.motorTimeoutS)
            c.requireDrop = o.optBoolean("exigir_sensor_caida", c.requireDrop)
            c.payTimeoutS = o.optInt("timeout_pago", c.payTimeoutS)
            c.serverUrl = o.optString("servidor", c.serverUrl)
            c.deviceToken = o.optString("clave_maquina", c.deviceToken)
            c.ledPort = o.optString("puerto_luces", c.ledPort)
            c.autoStart = o.optBoolean("arranque_automatico", c.autoStart)
            c.idPort = o.optString("puerto_dni", c.idPort)
            c.idRejectExpired = o.optBoolean("dni_rechazar_caducado", c.idRejectExpired)
            c.multiVend = o.optBoolean("cobro_por_producto", c.multiVend)
        } catch (e: Exception) {
            // fichero roto: valores por defecto
        }
        return c
    }

    @Synchronized
    fun saveConfig() = writeConfig(config)

    private fun writeConfig(c: Config) {
        val o = JSONObject()
            .put("puerto_motores", c.motorPort).put("puerto_nayax", c.mdbPort)
            .put("baudios", c.baud).put("pin_admin", c.adminPin).put("titulo", c.title)
            .put("timeout_motor", c.motorTimeoutS).put("exigir_sensor_caida", c.requireDrop)
            .put("timeout_pago", c.payTimeoutS)
            .put("servidor", c.serverUrl).put("clave_maquina", c.deviceToken)
            .put("puerto_luces", c.ledPort)
            .put("arranque_automatico", c.autoStart)
            .put("puerto_dni", c.idPort).put("dni_rechazar_caducado", c.idRejectExpired).put("cobro_por_producto", c.multiVend)
        atomicWrite(configFile, o.toString(2))
    }

    // ---------------- ventas
    @Synchronized
    fun recordSale(p: Product, result: SaleResult) {
        val isNew = !salesFile.exists()
        val date = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.ROOT).format(Date())
        val sb = StringBuilder()
        if (isNew) sb.append("fecha;codigo;producto;carril;precio;resultado\n")
        sb.append(listOf(date, p.code, p.name.replace(";", ","), p.lane,
            String.format(Locale.ROOT, "%.2f", p.price), result.name).joinToString(";")).append('\n')
        salesFile.appendText(sb.toString())
    }

    /** Linea de venta en el CSV local (copia de seguridad; la web es la que cuenta). */
    @Synchronized
    fun recordLine(name: String, code: String, lane: Int, price: Double, result: String) {
        val isNew = !salesFile.exists()
        val date = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.ROOT).format(Date())
        val sb = StringBuilder()
        if (isNew) sb.append("fecha;codigo;producto;carril;precio;resultado\n")
        sb.append(listOf(date, code, name.replace(";", ","), lane, String.format(Locale.ROOT, "%.2f", price), result).joinToString(";")).append('\n')
        salesFile.appendText(sb.toString())
    }

    /** Ventas OK de hoy: (numero, total en euros). */
    @Synchronized
    fun todaySummary(): Pair<Int, Double> {
        if (!salesFile.exists()) return 0 to 0.0
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Date())
        var n = 0
        var total = 0.0
        salesFile.forEachLine { line ->
            val c = line.split(";")
            if (c.size >= 6 && c[0].startsWith(today) && c[5] == SaleResult.OK.name) {
                n++
                total += c[4].toDoubleOrNull() ?: 0.0
            }
        }
        return n to total
    }

    private fun atomicWrite(f: File, text: String) {
        f.parentFile?.mkdirs()
        val tmp = File(f.parentFile, f.name + ".tmp")
        tmp.writeText(text)
        if (!tmp.renameTo(f)) {
            f.writeText(text)
            tmp.delete()
        }
    }
}

/** Registro en fichero (logs/log_AAAAMMDD.txt) + ultimas lineas en memoria para la pantalla de admin. */
class FileLogger(private val dir: File) : Logger {
    private val recentLines = ArrayDeque<String>()
    private val timeFmt = SimpleDateFormat("HH:mm:ss.SSS", Locale.ROOT)
    private val dayFmt = SimpleDateFormat("yyyyMMdd", Locale.ROOT)

    init { dir.mkdirs() }

    @Synchronized
    override fun log(tag: String, msg: String) {
        val now = Date()
        val line = "${timeFmt.format(now)} [$tag] $msg"
        android.util.Log.i("Vending", line)
        recentLines.addLast(line)
        while (recentLines.size > 500) recentLines.removeFirst()
        try {
            File(dir, "log_${dayFmt.format(now)}.txt").appendText(line + "\n")
        } catch (e: Exception) {
            // sin espacio o sin permiso: seguimos sin fichero
        }
    }

    @Synchronized
    fun recent(): List<String> = recentLines.toList()
}
