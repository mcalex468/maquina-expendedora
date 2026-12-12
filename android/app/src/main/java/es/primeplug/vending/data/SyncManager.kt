package es.primeplug.vending.data

import android.os.Handler
import android.os.Looper
import es.primeplug.vending.core.LineResult
import es.primeplug.vending.core.Logger
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Conexion con la web (POST /api/device/sync):
 *  - sube las ventas pendientes (guardadas en disco: no se pierden sin internet)
 *  - baja productos, carriles, stock, ofertas, anuncios y ajustes visuales
 * Se conecta cada 15 minutos y justo despues de cada venta (la base de datos gratuita
 * se apaga sola si no hay uso; conectarse cada pocos segundos gastaria el plan).
 */
class SyncManager(
    private val dir: File,
    private val log: Logger,
    private val config: () -> Config,
    private val appVersion: String,
    private val status: () -> Pair<Boolean, Boolean>
) {
    private val cacheFile = File(dir, "catalogo_web.json")
    private val pendingFile = File(dir, "ventas_pendientes.json")
    private val mediaDir = File(dir, "media").apply { mkdirs() }
    private val exec = Executors.newSingleThreadScheduledExecutor()
    private val main = Handler(Looper.getMainLooper())
    private val listeners = mutableListOf<(Catalog) -> Unit>()

    @Volatile var catalog: Catalog? = loadCache()
        private set
    @Volatile var lastSyncOk: Long = 0
        private set
    @Volatile var lastError: String = ""
        private set

    val configured: Boolean get() = config().deviceToken.isNotBlank() && config().serverUrl.isNotBlank()

    fun addListener(l: (Catalog) -> Unit) { synchronized(listeners) { listeners.add(l) } }
    fun removeListener(l: (Catalog) -> Unit) { synchronized(listeners) { listeners.remove(l) } }

    fun start() {
        exec.scheduleWithFixedDelay({ syncNow() }, 3, 15 * 60, TimeUnit.SECONDS)
        // Cada 30 s pregunta si hubo cambios en la web (no despierta la base de datos); si los hay, sincroniza ya
        exec.scheduleWithFixedDelay({ checkRev() }, 40, 30, TimeUnit.SECONDS)
    }

    @Volatile private var lastRev: String? = null

    private fun checkRev() {
        if (!configured) return
        try {
            val url = config().serverUrl.trimEnd('/') + "/api/device/rev"
            val conn = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 8_000; readTimeout = 8_000 }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val rev = JSONObject(body).optString("rev")
            if (rev.isBlank()) return
            val prev = lastRev
            lastRev = rev
            if (prev != null && prev != rev) {
                log.log("WEB", "Hay cambios en la web: sincronizando")
                syncNow()
            }
        } catch (e: Exception) {
            // sin internet: ya lo intentara en la siguiente vuelta
        }
    }

    fun requestSync() { exec.execute { syncNow() } }

    fun pendingCount(): Int = synchronized(this) { readPending().length() }

    /** Guarda las lineas de un pedido para subirlas (y pide sincronizar). */
    /** ref: codigo corto de la compra (sale en pantalla y en el QR para que el cliente avise). */
    fun recordOrder(results: List<LineResult>, ref: String? = null) {
        if (results.isEmpty()) return
        val orderRef = ref ?: if (results.size > 1) UUID.randomUUID().toString() else null
        val now = iso(Date())
        synchronized(this) {
            val arr = readPending()
            for (r in results) {
                arr.put(JSONObject().apply {
                    put("id", UUID.randomUUID().toString())
                    put("lane", r.line.lane)
                    put("price", r.line.price)
                    put("result", r.result.name)
                    put("laneEmpty", r.laneEmpty)
                    put("createdAt", now)
                    orderRef?.let { put("orderRef", it) }
                    r.line.offerId?.let { put("offerId", it) }
                })
            }
            writeAtomic(pendingFile, arr.toString())
        }
        // stock local al momento, sin esperar a la web
        catalog?.let { c ->
            for (r in results) {
                val lane = c.lanes.firstOrNull { it.lane == r.line.lane } ?: continue
                if (r.result.name == "OK") lane.stock = maxOf(0, lane.stock - 1)
                // si no cayo NO se pone a 0: puede estar atascado; se revisa y se corrige en la web
            }
            notifyListeners(c)
        }
        requestSync()
    }

    private fun syncNow() {
        if (!configured) return
        val cfg = config()
        try {
            val pending = synchronized(this) { readPending() }
            val (motorOk, nayaxOk) = status()
            val body = JSONObject()
                .put("appVersion", appVersion)
                .put("status", JSONObject().put("motor", motorOk).put("nayax", nayaxOk))
                .put("sales", pending)
            val url = cfg.serverUrl.trimEnd('/') + "/api/device/sync"
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15_000
                readTimeout = 30_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Authorization", "Bearer " + cfg.deviceToken.trim())
            }
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            if (code !in 200..299) throw RuntimeException("HTTP $code ${text.take(120)}")

            val resp = JSONObject(text)
            // quitar de la cola las ventas confirmadas
            val acked = resp.optJSONArray("ackSales")?.let { a -> (0 until a.length()).map { a.getString(it) }.toSet() } ?: emptySet()
            synchronized(this) {
                val now = readPending()
                val keep = JSONArray()
                for (i in 0 until now.length()) if (now.getJSONObject(i).optString("id") !in acked) keep.put(now.getJSONObject(i))
                writeAtomic(pendingFile, keep.toString())
            }
            val c = Catalog.parse(text)
            writeAtomic(cacheFile, text)
            catalog = c
            lastSyncOk = System.currentTimeMillis()
            lastError = ""
            log.log("WEB", "Sincronizado: ${c.lanes.size} carriles, ${c.offers.size} ofertas, ${c.ads.size} anuncios, ${acked.size} ventas subidas")
            notifyListeners(c)
            prefetchMedia(c)
        } catch (e: Exception) {
            lastError = e.message ?: e.javaClass.simpleName
            log.log("WEB", "No se pudo sincronizar: $lastError (se reintenta en 15 min o tras la próxima venta)")
        }
    }

    private fun notifyListeners(c: Catalog) {
        val ls = synchronized(listeners) { listeners.toList() }
        main.post { ls.forEach { it(c) } }
    }

    // ---------------------------------------------------------------- imagenes y videos en disco
    /** Ruta local de un archivo de la web (null si aun no se ha descargado). */
    fun localMedia(url: String): File? = mediaFile(url).takeIf { url.isNotBlank() && it.exists() && it.length() > 0 }

    private fun mediaFile(url: String): File {
        val ext = url.substringBefore('?').substringAfterLast('.', "bin").take(5).lowercase(Locale.ROOT)
        return File(mediaDir, sha1(url) + "." + ext)
    }

    /** Descarga (si hace falta) y devuelve el archivo local. Llamar fuera del hilo principal. */
    fun fetchMedia(url: String): File? {
        if (url.isBlank()) return null
        val f = mediaFile(url)
        if (f.exists() && f.length() > 0) return f
        return try {
            val tmp = File(f.path + ".part")
            val conn = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 15_000; readTimeout = 60_000 }
            conn.inputStream.use { inp -> tmp.outputStream().use { inp.copyTo(it) } }
            if (tmp.renameTo(f)) f else null
        } catch (e: Exception) {
            log.log("WEB", "No se pudo descargar ${url.takeLast(40)}: ${e.message}")
            null
        }
    }

    private fun prefetchMedia(c: Catalog) {
        val urls = (c.ads.map { it.url } + c.lanes.map { it.product.imageUrl } + c.offers.map { it.imageUrl } +
            listOf(c.visual.logoUrl, c.visual.footerImageUrl)).filter { it.isNotBlank() }.distinct()
        urls.forEach { fetchMedia(it) }
        // borrar archivos que ya no se usan
        val keep = urls.map { mediaFile(it).name }.toSet()
        mediaDir.listFiles()?.filter { it.name !in keep && !it.name.endsWith(".part") }?.forEach { it.delete() }
        catalog?.let { notifyListeners(it) }
    }

    // ---------------------------------------------------------------- utilidades
    private fun loadCache(): Catalog? = try {
        if (cacheFile.exists()) Catalog.parse(cacheFile.readText()) else null
    } catch (e: Exception) {
        null
    }

    private fun readPending(): JSONArray = try {
        if (pendingFile.exists()) JSONArray(pendingFile.readText()) else JSONArray()
    } catch (e: Exception) {
        JSONArray()
    }

    private fun writeAtomic(f: File, text: String) {
        val tmp = File(f.path + ".tmp")
        tmp.writeText(text)
        if (!tmp.renameTo(f)) { f.writeText(text); tmp.delete() }
    }

    private fun iso(d: Date): String =
        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(d)

    private fun sha1(s: String): String =
        MessageDigest.getInstance("SHA-1").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }.take(24)
}
