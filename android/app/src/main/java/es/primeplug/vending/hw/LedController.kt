package es.primeplug.vending.hw

import es.primeplug.vending.core.Logger
import es.primeplug.vending.data.LightsConfig
import es.primeplug.vending.protocol.Leds
import es.primeplug.vending.protocol.toHex
import java.util.Calendar
import java.util.TimeZone
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Aplica la configuracion de luces de la web. Cada minuto mira que deberia haber
 * (segun el interruptor y el horario, hora de Madrid) y solo escribe si cambia.
 * Cada 30 min lo vuelve a mandar por si el controlador se reinicio.
 * El puerto se abre, se escribe y se cierra: el controlador no responde nada.
 */
class LedController(
    private val port: () -> String,
    private val config: () -> LightsConfig?,
    private val log: Logger,
    private val opener: (String) -> PortOpener = { DevicePortOpener(it, 9600) }
) {
    private val exec = Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "luces").apply { isDaemon = true } }
    @Volatile private var lastSent: String? = null
    @Volatile private var lastSentAt = 0L
    @Volatile var lastState: String = "sin datos de la web"
        private set

    fun start() {
        exec.scheduleWithFixedDelay({ tick() }, 5, 60, TimeUnit.SECONDS)
    }

    /** Volver a aplicar ya (por ejemplo, justo despues de sincronizar). */
    fun refresh(force: Boolean = false) {
        exec.execute { tick(force) }
    }

    /** Prueba manual desde administracion. */
    fun sendNow(bytes: ByteArray, what: String) {
        exec.execute {
            if (write(bytes)) {
                lastSent = null // que el siguiente tick vuelva a poner lo de la web
                log.log("LUCES", "Prueba: $what")
            }
        }
    }

    private fun tick(force: Boolean = false) {
        try {
            val c = config() ?: return
            if (port().isBlank()) return
            val cmd = Leds.command(c, nowMinute())
            val key = cmd.toHex()
            val stale = System.currentTimeMillis() - lastSentAt > 30 * 60_000L
            if (!force && key == lastSent && !stale) return
            if (write(cmd)) {
                val on = Leds.shouldBeOn(c, nowMinute()) && c.brightness > 0
                lastState = if (on) "encendidas (${c.mode}, ${c.brightness} %)" else "apagadas"
                if (key != lastSent) log.log("LUCES", "Luces $lastState -> $key")
                lastSent = key
                lastSentAt = System.currentTimeMillis()
            }
        } catch (e: Exception) {
            log.log("LUCES", "Error: ${e.message}")
        }
    }

    private fun write(bytes: ByteArray): Boolean = try {
        opener(port()).open().use { io ->
            io.output.write(bytes)
            io.output.flush()
            Thread.sleep(50)
        }
        true
    } catch (e: Exception) {
        log.log("LUCES", "No se pudo escribir en ${port()}: ${e.message}")
        false
    }

    fun close() = exec.shutdownNow()

    companion object {
        fun nowMinute(): Int {
            val cal = Calendar.getInstance(TimeZone.getTimeZone("Europe/Madrid"))
            return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)
        }
    }
}
