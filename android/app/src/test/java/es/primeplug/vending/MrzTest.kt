package es.primeplug.vending

import es.primeplug.vending.protocol.Mrz
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

/** MRZ de documentos inventados (datos de ejemplo, no reales). */
class MrzTest {
    private fun td1(birth: String, exp: String): String {
        val l1 = "IDESPAAA000000" + "0" + "12345678Z<<<<<<".padEnd(15, '<')
        val l2core = birth + Mrz.check(birth) + "F" + exp + Mrz.check(exp) + "ESP"
        val l2 = l2core.padEnd(29, '<') + "0"
        val l3 = "ESPANOLA<ESPANOLA<<CARMEN".padEnd(30, '<')
        return l1.take(30) + l2 + l3
    }

    private fun day(y: Int, m: Int, d: Int) = Calendar.getInstance().apply { set(y, m - 1, d) }

    @Test fun digito_de_control_icao() {
        // ejemplo del documento ICAO 9303: 520727 -> 3
        assertEquals(3, Mrz.check("520727"))
        assertEquals(6, Mrz.check("L898902C3"))
    }

    @Test fun dni_td1_mayor_y_menor() {
        val adult = Mrz.parse(td1("900115", "300101"), nowYear = 2026)
        assertNotNull(adult)
        assertEquals(Triple(1990, 1, 15), adult!!.birthYmd)
        assertEquals(36, Mrz.age(adult.birthYmd, day(2026, 12, 11)))
        // 18 anos justo mananana -> todavia 17
        val teen = Mrz.parse(td1("081212", "300101"), nowYear = 2026)!!
        assertEquals(Triple(2008, 12, 12), teen.birthYmd)
        assertEquals(17, Mrz.age(teen.birthYmd, day(2026, 12, 11)))
        assertEquals(18, Mrz.age(teen.birthYmd, day(2026, 12, 12)))
    }

    @Test fun como_lo_manda_el_lector() {
        // texto pegado con saltos de linea al final, como sale por el puerto serie
        val raw = td1("950630", "290415") + "\n\n"
        val r = Mrz.parse(raw, nowYear = 2026)!!
        assertEquals("TD1", r.format)
        assertEquals(Triple(2029, 4, 15), r.expiryYmd)
        assertFalse(Mrz.expired(r.expiryYmd, day(2026, 12, 11)))
        assertTrue(Mrz.expired(r.expiryYmd, day(2030, 1, 1)))
    }

    @Test fun lectura_mala_no_vale() {
        val bad = td1("900115", "300101").replaceRange(36, 37, "9") // digito de control de nacimiento roto
        assertNull(Mrz.parse(bad, nowYear = 2026))
        assertNull(Mrz.parse("hola", nowYear = 2026))
    }

    @Test fun pasaporte_td3() {
        // ejemplo ICAO 9303 (Utopia)
        val l1 = "P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<"
        val l2 = "L898902C36UTO7408122F1204159ZE184226B<<<<<10"
        val r = Mrz.parse(l1 + "\n" + l2, nowYear = 2026)!!
        assertEquals("TD3", r.format)
        assertEquals(Triple(1974, 8, 12), r.birthYmd)
    }
}
