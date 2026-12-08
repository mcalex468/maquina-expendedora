package es.primeplug.vending

import es.primeplug.vending.core.Logger
import es.primeplug.vending.core.MdbPort
import es.primeplug.vending.core.MotorPort
import es.primeplug.vending.core.SaleResult
import es.primeplug.vending.core.SaleRunner
import es.primeplug.vending.protocol.Mdb
import es.primeplug.vending.protocol.MdbEvent
import es.primeplug.vending.protocol.Motor
import es.primeplug.vending.protocol.MotorFrame
import es.primeplug.vending.protocol.toHex
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Collections
import java.util.concurrent.LinkedBlockingQueue

/** Simulaciones de la venta completa, sin maquina. */
class SaleRunnerTest {

    private val log = Logger { tag, msg -> println("[$tag] $msg") }

    /** Placa de motores simulada: responde OK con caida 1 (cae) o 0 (no cae). */
    class FakeMotor(private val drop: Boolean, private val respond: Boolean = true) : MotorPort {
        override val events = LinkedBlockingQueue<MotorFrame>()
        val sent: MutableList<ByteArray> = Collections.synchronizedList(mutableListOf())
        override fun send(data: ByteArray): Boolean {
            sent.add(data)
            if (respond) {
                val tray = data[4].toInt() and 0xFF
                Thread {
                    Thread.sleep(50)
                    events.offer(Motor.parse(Motor.bytesOf(0xAA, 0x0B, 0x01, 0x02, tray,
                        if (drop) 1 else 0, 0, 0, 0, 0, 0xBB)))
                }.start()
            }
            return true
        }
    }

    /** Lector Nayax simulado: approve = true aprueba, false deniega, null no contesta. */
    class FakeMdb(private val approve: Boolean?) : MdbPort {
        override val events = LinkedBlockingQueue<MdbEvent>()
        override val scale = 1
        override val decimals = 2
        val sent: MutableList<String> = Collections.synchronizedList(mutableListOf())
        override fun sendHex(hex: String): Boolean {
            sent.add(hex)
            if (hex.startsWith("1300") && approve != null) {
                Thread {
                    Thread.sleep(50)
                    events.offer(Mdb.interpret(if (approve) "1005" + hex.substring(4, 8) else "1006"))
                }.start()
            }
            return true
        }
    }

    @Test
    fun ventaOk_confirmaElCobro() {
        val motor = FakeMotor(drop = true)
        val mdb = FakeMdb(approve = true)
        val out = SaleRunner(motor, mdb, log).run(203, 1.0)
        assertEquals(SaleResult.OK, out.result)
        assertEquals("1300006400CB", mdb.sent[0]) // 1,00 EUR, producto 203 = 0x00CB
        assertEquals("AA 06 01 01 0D 0A BB", motor.sent.single().toHex()) // bandeja 13
        assertTrue(mdb.sent.contains(Mdb.vendSuccess(203)))
        assertEquals("1304", mdb.sent.last())
    }

    @Test
    fun noCae_anulaElCobroYMarcaCarrilVacio() {
        val mdb = FakeMdb(approve = true)
        val out = SaleRunner(FakeMotor(drop = false), mdb, log).run(101, 5.0)
        assertEquals(SaleResult.DISPENSE_FAILED, out.result)
        assertTrue(out.laneLooksEmpty)
        assertTrue(mdb.sent.contains(Mdb.vendFailure(101)))
        assertFalse(mdb.sent.contains(Mdb.vendSuccess(101)))
        assertEquals("1304", mdb.sent.last())
    }

    @Test
    fun placaNoResponde_anulaElCobro() {
        val mdb = FakeMdb(approve = true)
        val out = SaleRunner(FakeMotor(drop = true, respond = false), mdb, log, motorTimeoutS = 0).run(101, 5.0)
        assertEquals(SaleResult.DISPENSE_FAILED, out.result)
        assertFalse(out.laneLooksEmpty)
        assertTrue(mdb.sent.contains(Mdb.vendFailure(101)))
    }

    @Test
    fun pagoDenegado_noMueveMotor() {
        val motor = FakeMotor(drop = true)
        val out = SaleRunner(motor, FakeMdb(approve = false), log).run(101, 5.0)
        assertEquals(SaleResult.DENIED, out.result)
        assertTrue(motor.sent.isEmpty())
    }

    @Test
    fun sinPago_cancelaPorTiempo() {
        val motor = FakeMotor(drop = true)
        val mdb = FakeMdb(approve = null)
        val out = SaleRunner(motor, mdb, log, payTimeoutMs = 400).run(101, 5.0)
        assertEquals(SaleResult.PAY_TIMEOUT, out.result)
        assertTrue(mdb.sent.contains("1301"))
        assertTrue(motor.sent.isEmpty())
    }

    @Test
    fun clienteCancela() {
        val motor = FakeMotor(drop = true)
        val mdb = FakeMdb(approve = null)
        val r = SaleRunner(motor, mdb, log, payTimeoutMs = 10_000)
        Thread { Thread.sleep(300); r.cancelRequested.set(true) }.start()
        val out = r.run(101, 5.0)
        assertEquals(SaleResult.CANCELLED, out.result)
        assertTrue(mdb.sent.contains("1301"))
        assertTrue(motor.sent.isEmpty())
    }
}
