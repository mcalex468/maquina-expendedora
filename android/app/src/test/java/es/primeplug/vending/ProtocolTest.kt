package es.primeplug.vending

import es.primeplug.vending.protocol.Mdb
import es.primeplug.vending.protocol.Motor
import es.primeplug.vending.protocol.MotorFrameParser
import es.primeplug.vending.protocol.toHex
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ProtocolTest {

    private fun hex(s: String) = Mdb.hexToBytes(s)

    @Test
    fun laneToTray_confirmadoEnLaMaquina() {
        assertEquals(1, Motor.laneToTray(101))
        assertEquals(10, Motor.laneToTray(110))
        assertEquals(11, Motor.laneToTray(201))
        assertEquals(13, Motor.laneToTray(203))
        assertEquals(33, Motor.laneToTray(403))
        assertEquals(50, Motor.laneToTray(510))
    }

    @Test(expected = IllegalArgumentException::class)
    fun laneToTray_fueraDeRango() {
        Motor.laneToTray(111)
    }

    @Test
    fun ordenesMotor_igualQueEnElLog() {
        // Log real 8-dic-2026: "[MOTOR >>] AA 06 01 01 03 0A BB"
        assertEquals("AA 06 01 01 03 0A BB", Motor.buildDeliver(3, 10).toHex())
        assertEquals("AA 06 03 02 00 BB", Motor.heartbeatReply().toHex())
    }

    @Test
    fun parser_separaTramasYDescartaBasura() {
        val p = MotorFrameParser()
        val data = hex("00AA0B0100010100000000BB") + hex("AA0F0301") + ByteArray(10) + hex("BB")
        val frames = p.feed(data)
        assertEquals(2, frames.size)
        val d = Motor.parse(frames[0])
        assertEquals(1, d.tray)
        assertEquals(1, d.drop)
    }

    @Test
    fun parser_respuestaRealDeDispensado() {
        // Log real: AA 0B 01 02 03 01 00 00 00 00 BB -> dispensar OK, bandeja 3, caida 1
        val frames = MotorFrameParser().feed(hex("AA0B0102030100000000BB"))
        val f = Motor.parse(frames.single())
        assertTrue(f.isDeliverResult)
        assertEquals(Motor.SYM_OK, f.symbol)
        assertEquals(3, f.tray)
        assertEquals(1, f.drop)
    }

    @Test
    fun parser_heartbeat() {
        val f = Motor.parse(MotorFrameParser().feed(hex("AA060301" + "01".repeat(10) + "BB")).single())
        assertTrue(f.isHeartbeatRequest)
        assertEquals(10, f.sensors?.size)
    }

    @Test
    fun ordenesNayax_igualQueEnElLog() {
        assertEquals("130001F40001", Mdb.vendRequest(500, 1))
        // Log real: 1,00 EUR carril 103 -> "130000640067", confirmacion "13020067"
        assertEquals("130000640067", Mdb.vendRequest(100, 103))
        assertEquals("13020067", Mdb.vendSuccess(103))
        assertEquals("13030067", Mdb.vendFailure(103))
    }

    @Test
    fun normalize_textoYBinario() {
        assertEquals("00", Mdb.normalize("00 \r\n".toByteArray()))
        assertEquals("100501F4", Mdb.normalize(hex("100501F4")))
        // bruto real: 31 30 20 30 35 20 30 30 20 36 34 0D 0A
        assertEquals("10050064", Mdb.normalize(hex("31302030352030302036340D0A")))
    }

    @Test
    fun interpret_ventaAprobadaYConfig() {
        val ok = Mdb.interpret("10050064")
        assertEquals("05", ok.event)
        assertEquals(100, ok.amountUnits)
        val cfg = Mdb.interpret("010319780102780D1D")
        assertEquals("01", cfg.event)
        assertEquals(3, cfg.level)
        assertEquals(1, cfg.scale)
        assertEquals(2, cfg.decimals)
        assertEquals("06", Mdb.interpret("1006").event)
        assertEquals("00", Mdb.interpret("00").event)
    }

    @Test
    fun euros() {
        assertEquals(100, Mdb.eurosToUnits(1.0, 1, 2))
        assertEquals(3500, Mdb.eurosToUnits(35.0, 1, 2))
        assertEquals(1.0, Mdb.unitsToEuros(100, 1, 2), 1e-9)
    }
}
