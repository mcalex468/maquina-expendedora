package es.primeplug.vending.hw

import es.primeplug.vending.core.Logger
import es.primeplug.vending.protocol.Mrz
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Lector de DNI / pasaporte ZD6800R (puerto serie, 115200). Manda sola la MRZ en texto cuando se
 * pasa el documento. Solo se abre mientras se espera una verificacion de edad.
 */
class IdReader(
    private val port: () -> String,
    private val baud: Int = 115200,
    private val log: Logger,
    private val opener: (String, Int) -> PortOpener = { p, b -> DevicePortOpener(p, b) }
) {
    private val running = AtomicBoolean(false)
    @Volatile private var thread: Thread? = null

    /** Empieza a escuchar; llama a onRead (en otro hilo) con cada MRZ valida. onError si no se puede abrir. */
    fun start(onRead: (Mrz.Result) -> Unit, onInvalid: () -> Unit = {}, onError: (String) -> Unit) {
        stop()
        if (port().isBlank()) {
            onError("Lector de DNI desactivado")
            return
        }
        running.set(true)
        thread = Thread({
            try {
                opener(port(), baud).open().use { io ->
                    val buf = ByteArray(512)
                    val acc = StringBuilder()
                    var lastByte = 0L
                    while (running.get()) {
                        val n = io.input.available()
                        if (n > 0) {
                            val r = io.input.read(buf, 0, minOf(n, buf.size))
                            for (i in 0 until r) acc.append((buf[i].toInt() and 0xFF).toChar())
                            lastByte = System.currentTimeMillis()
                            if (acc.length > 4000) acc.delete(0, acc.length - 1000)
                        } else {
                            // fin de lectura: 250 ms sin datos
                            if (acc.isNotEmpty() && System.currentTimeMillis() - lastByte > 250) {
                                val res = Mrz.parse(acc.toString())
                                acc.clear()
                                if (res != null) onRead(res) else {
                                    log.log("DNI", "Lectura no válida, se pide repetir")
                                    onInvalid()
                                }
                            }
                            Thread.sleep(40)
                        }
                    }
                }
            } catch (e: Exception) {
                if (running.get()) {
                    log.log("DNI", "No se pudo abrir el lector (${port()}): ${e.message}")
                    onError("No se pudo abrir el lector de DNI")
                }
            }
        }, "lector-dni").apply { isDaemon = true; start() }
    }

    fun stop() {
        running.set(false)
        thread?.interrupt()
        thread = null
    }
}
