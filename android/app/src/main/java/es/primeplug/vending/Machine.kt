package es.primeplug.vending

import android.app.Application
import android.content.Context
import es.primeplug.vending.data.Catalog
import es.primeplug.vending.data.FileLogger
import es.primeplug.vending.data.SyncManager
import es.primeplug.vending.data.Store
import es.primeplug.vending.hw.DevicePortOpener
import es.primeplug.vending.hw.IdReader
import es.primeplug.vending.hw.LedController
import es.primeplug.vending.hw.MdbLink
import es.primeplug.vending.hw.MotorLink
import java.io.File

class VendingApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Machine.init(this)
    }
}

/** Estado global de la maquina: datos guardados, registro y enlaces con motores y Nayax. */
object Machine {
    /** App del fabricante, para volver a ella desde la pantalla de admin. */
    const val MANUFACTURER_PACKAGE = "com.csm.vending"
    /** El usuario eligio volver a la app del fabricante: no ponerse delante hasta el proximo encendido. */
    @Volatile var manufacturerRequested = false

    lateinit var log: FileLogger
        private set
    lateinit var store: Store
        private set
    var motor: MotorLink? = null
        private set
    var mdb: MdbLink? = null
        private set
    lateinit var dataDir: File
        private set
    lateinit var sync: SyncManager
        private set
    lateinit var leds: LedController
        private set
    val idReader: IdReader by lazy { IdReader({ store.config.idPort }, 115200, log) }
    const val VERSION = "0.8.3"
    private var initialized = false

    @Synchronized
    fun init(ctx: Context) {
        if (initialized) return
        dataDir = ctx.getExternalFilesDir(null) ?: ctx.filesDir
        log = FileLogger(File(dataDir, "logs"))
        store = Store(dataDir)
        sync = SyncManager(dataDir, log, { store.config }, VERSION, { motorAlive() to nayaxConnected() })
        sync.start()
        // Luces: segun lo que diga la web (si la maquina no esta conectada a la web, no se tocan)
        leds = LedController({ store.config.ledPort }, { if (sync.configured) sync.catalog?.lights else null }, log)
        leds.start()
        sync.addListener { leds.refresh() }
        initialized = true
        log.log("APP", "Aplicacion $VERSION iniciada. Datos en ${dataDir.absolutePath}")
    }

    /** Abre los puertos. Antes hay que cerrar la app del fabricante (Software Close). */
    @Synchronized
    fun start() {
        if (motor != null) return
        val c = store.config
        motor = MotorLink(DevicePortOpener(c.motorPort, c.baud), log).also { it.start() }
        mdb = MdbLink(DevicePortOpener(c.mdbPort, c.baud), log).also { it.start() }
        log.log("APP", "Abriendo motores en ${c.motorPort} y Nayax en ${c.mdbPort}")
    }

    @Synchronized
    fun stop() {
        motor?.close()
        mdb?.close()
        motor = null
        mdb = null
        if (initialized) log.log("APP", "Puertos cerrados")
    }

    fun restart() {
        stop()
        start()
    }

    /** Catalogo de la web si la maquina esta conectada; si no, el local (modo sin web). */
    fun catalog(): Catalog =
        (if (sync.configured) sync.catalog else null) ?: Catalog.fromLocal(store.products, store.config.title)

    fun motorAlive(): Boolean = motor?.alive() == true
    fun nayaxConnected(): Boolean = mdb?.connected == true
    fun ready(): Boolean = motorAlive() && nayaxConnected()

    fun statusLine(): String {
        val m = when {
            motor == null -> "cerrado"
            motorAlive() -> "OK"
            motor?.connected == true -> "sin senal de la placa"
            else -> "desconectado"
        }
        val n = if (nayaxConnected()) "OK" else "desconectado"
        return "Motores: $m  ·  Nayax: $n"
    }
}
