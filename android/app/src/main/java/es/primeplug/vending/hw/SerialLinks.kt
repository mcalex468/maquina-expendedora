package es.primeplug.vending.hw

import android.serialport.SerialPort
import es.primeplug.vending.core.Logger
import es.primeplug.vending.core.MdbPort
import es.primeplug.vending.core.MotorPort
import es.primeplug.vending.protocol.Mdb
import es.primeplug.vending.protocol.MdbEvent
import es.primeplug.vending.protocol.Motor
import es.primeplug.vending.protocol.MotorFrame
import es.primeplug.vending.protocol.MotorFrameParser
import es.primeplug.vending.protocol.toHex
import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.LinkedBlockingQueue

interface SerialIO : Closeable {
    val input: InputStream
    val output: OutputStream
}

fun interface PortOpener {
    fun open(): SerialIO
}

/** Abre un puerto real de la placa (/dev/ttyS5 motores, /dev/ttyS9 Nayax) a 8N1. */
class DevicePortOpener(private val path: String, private val baud: Int) : PortOpener {
    override fun open(): SerialIO {
        // Los puertos de la placa ya tienen permisos 777; su solo se usaria si no
        SerialPort.setSuPath("/system/xbin/su")
        val sp = SerialPort.newBuilder(path, baud).build()
        val inp = sp.inputStream
        val out = sp.outputStream
        return object : SerialIO {
            override val input: InputStream = inp
            override val output: OutputStream = out
            override fun close() {
                try { inp.close() } catch (e: Exception) { }
                try { out.close() } catch (e: Exception) { }
                try { sp.close() } catch (e: Exception) { }
            }
        }
    }
}

/**
 * Hilo lector con reconexion automatica: si el puerto falla, lo cierra y
 * reintenta abrirlo cada 2 s (como la version de Python).
 */
abstract class SerialLink(
    private val name: String,
    private val opener: PortOpener,
    protected val log: Logger
) {
    @Volatile var connected = false
        private set
    @Volatile private var alive = true
    @Volatile private var io: SerialIO? = null
    private val lock = Any()
    private var openErrorLogged = false

    fun start() {
        val t = Thread({ loop() }, "serial-$name")
        t.isDaemon = true
        t.start()
    }

    protected fun write(data: ByteArray, logText: String, quiet: Boolean = false): Boolean {
        synchronized(lock) {
            val p = io
            if (p == null) {
                log.log(name, "AVISO: puerto no conectado, no se envia $logText")
                return false
            }
            return try {
                if (!quiet) log.log("$name >>", logText)
                p.output.write(data)
                p.output.flush()
                true
            } catch (e: Exception) {
                lost(e)
                false
            }
        }
    }

    private fun lost(e: Exception) {
        connected = false
        log.log(name, "AVISO: conexion perdida (${e.message}). Reintentando...")
        synchronized(lock) {
            try { io?.close() } catch (x: Exception) { }
            io = null
        }
        onReset()
    }

    protected open fun onReset() {}
    protected open fun onConnected() {}
    protected open fun onIdle() {}
    protected abstract fun onData(data: ByteArray)

    private fun loop() {
        while (alive) {
            val p = io
            if (p == null) {
                try {
                    val opened = opener.open()
                    synchronized(lock) { io = opened }
                    connected = true
                    openErrorLogged = false
                    log.log(name, "puerto abierto")
                    onConnected()
                } catch (e: Exception) {
                    if (!openErrorLogged) {
                        log.log(name, "no se puede abrir el puerto (${e.message}). Reintentando cada 2 s")
                        openErrorLogged = true
                    }
                    sleep(2000)
                }
                continue
            }
            try {
                val n = p.input.available()
                if (n > 0) {
                    val buf = ByteArray(minOf(n, 512))
                    val r = p.input.read(buf)
                    if (r > 0) onData(buf.copyOf(r))
                } else {
                    onIdle()
                    sleep(15)
                }
            } catch (e: Exception) {
                if (alive) lost(e)
            }
        }
    }

    fun close() {
        alive = false
        connected = false
        synchronized(lock) {
            try { io?.close() } catch (e: Exception) { }
            io = null
        }
    }

    protected fun sleep(ms: Long) {
        try { Thread.sleep(ms) } catch (e: InterruptedException) { }
    }
}

class MotorLink(opener: PortOpener, log: Logger) : SerialLink("MOTOR", opener, log), MotorPort {
    override val events = LinkedBlockingQueue<MotorFrame>()
    @Volatile var autoHeartbeat = true
    @Volatile var lastHeartbeatAt = 0L
        private set
    @Volatile var lastSensors: List<Int>? = null
        private set
    private var parser = MotorFrameParser()

    override fun onReset() { parser = MotorFrameParser() }

    override fun onData(data: ByteArray) {
        for (raw in parser.feed(data)) {
            val f = Motor.parse(raw)
            if (f.isHeartbeatRequest) {
                lastHeartbeatAt = System.currentTimeMillis()
                if (f.sensors != lastSensors) log.log("MOTOR <<", "${f.hex}  -> ${f.describe()}")
                lastSensors = f.sensors
                if (autoHeartbeat) write(Motor.heartbeatReply(), "heartbeat", quiet = true)
                continue
            }
            log.log("MOTOR <<", "${f.hex}  -> ${f.describe()}")
            if (f.type == Motor.TYPE_DELIVER) events.offer(f)
        }
    }

    override fun send(data: ByteArray): Boolean = write(data, data.toHex())

    /** La placa manda un heartbeat cada ~5 s: si hace mas de 15 s que no llega, algo falla. */
    fun alive(now: Long = System.currentTimeMillis()): Boolean =
        connected && now - lastHeartbeatAt < 15_000
}

class MdbLink(opener: PortOpener, log: Logger) : SerialLink("NAYAX", opener, log), MdbPort {
    override val events = LinkedBlockingQueue<MdbEvent>()
    @Volatile private var scaleValue = 1
    @Volatile private var decimalsValue = 2
    override val scale: Int get() = scaleValue
    override val decimals: Int get() = decimalsValue
    /** Al abrir el puerto, enviar la secuencia de inicio del lector. */
    @Volatile var autoInit = true
    private val buf = ByteArrayOutputStream()
    private var lastRx = 0L

    override fun onConnected() {
        if (autoInit) Thread { sleep(500); initReader() }.start()
    }

    override fun onReset() { buf.reset() }

    override fun onData(data: ByteArray) {
        lastRx = System.currentTimeMillis()
        for (b in data) {
            buf.write(b.toInt())
            if (b.toInt() == '\n'.code) {
                val line = buf.toByteArray()
                buf.reset()
                if (String(line, Charsets.US_ASCII).isNotBlank()) emit(line)
            }
        }
    }

    override fun onIdle() {
        if (buf.size() > 0 && System.currentTimeMillis() - lastRx > 80) {
            emit(buf.toByteArray())
            buf.reset()
        }
    }

    private fun emit(raw: ByteArray) {
        val hex = Mdb.normalize(raw)
        val ev = Mdb.interpret(hex)
        if (ev.scale != null && ev.decimals != null) {
            scaleValue = ev.scale
            decimalsValue = ev.decimals
        }
        val extra = when {
            ev.amountUnits != null -> String.format(java.util.Locale.ROOT, " | importe=%.2f",
                Mdb.unitsToEuros(ev.amountUnits, scale, decimals))
            ev.scale != null -> " | nivel=${ev.level} escala=${ev.scale} decimales=${ev.decimals}"
            else -> ""
        }
        log.log("NAYAX <<", "$hex -> ${ev.source}: ${ev.text}$extra")
        if (events.size > 200) events.clear()
        events.offer(ev)
    }

    override fun sendHex(hex: String): Boolean {
        val h = hex.replace(" ", "").uppercase(java.util.Locale.ROOT)
        return write(Mdb.hexToBytes(h), h)
    }

    /** Secuencia de inicio del lector (la misma que el boton "Iniciar lector" de Python). */
    fun initReader() {
        for (k in Mdb.INIT_SEQUENCE) {
            if (!sendHex(Mdb.CMD.getValue(k))) return
            sleep(1500)
        }
        log.log("NAYAX", "Secuencia de inicio enviada. Lector listo.")
    }
}
