package es.primeplug.vending

import es.primeplug.vending.core.Logger
import es.primeplug.vending.core.MdbPort
import es.primeplug.vending.core.MotorPort
import es.primeplug.vending.core.OrderRunner
import es.primeplug.vending.core.SaleResult
import es.primeplug.vending.core.buildLines
import es.primeplug.vending.core.priceCart
import es.primeplug.vending.data.Catalog
import es.primeplug.vending.data.LightsConfig
import es.primeplug.vending.protocol.Leds
import es.primeplug.vending.protocol.Mdb
import es.primeplug.vending.protocol.MdbEvent
import es.primeplug.vending.protocol.Motor
import es.primeplug.vending.protocol.MotorFrame
import es.primeplug.vending.protocol.toHex
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Collections
import java.util.concurrent.LinkedBlockingQueue

/** Catalogo de la web, cesta con ofertas, pedidos de varios productos y luces. */
class V2Test {
    private val log = Logger { tag, msg -> println("[$tag] $msg") }

    // Respuesta de ejemplo de /api/device/sync (recortada)
    private val json = """
    {"machine":{"id":1,"name":"PRIMEPLUG 1"},
     "visual":{"theme":"noche","layout":"cuadricula","allowCart":true,"maxCartItems":4,"idleSeconds":5},
     "lights":{"on":true,"mode":"rojo","brightness":40,"schedule":true,"offFrom":"01:30","offTo":"09:00"},
     "themes":{"day":{"dark":false,"colors":{"background":"#f5f5f7","surface":"#ffffff","text":"#1d1d1f","muted":"#6e6e73","accent":"#7b3fe4","button":"#1d1d1f","buttonText":"#ffffff"}}},
     "ads":[{"id":1,"kind":"image","url":"https://x/a.jpg","durationS":8}],
     "offers":[{"id":7,"name":"2 Oxbar","description":"","price":20,"imageUrl":"","autoApply":true,"items":[{"productId":4,"qty":2}]},
               {"id":8,"name":"Palitos + Oxbar","description":"","price":15,"imageUrl":"","autoApply":false,"items":[{"productId":1,"qty":1},{"productId":4,"qty":1}]}],
     "categories":[{"id":1,"name":"Vapers","sort":1}],
     "lanes":[
       {"lane":101,"enabled":true,"capacity":9,"stock":3,"product":{"id":1,"code":"206","name":"Palitos","description":"","price":5,"adultOnly":false,"imageUrl":"","categoryId":null,"hiddenDays":[]}},
       {"lane":203,"enabled":true,"capacity":9,"stock":1,"product":{"id":4,"code":"203","name":"Oxbar","description":"","price":12,"adultOnly":true,"imageUrl":"","categoryId":1,"hiddenDays":[5]}},
       {"lane":303,"enabled":true,"capacity":9,"stock":2,"product":{"id":4,"code":"203","name":"Oxbar","description":"","price":12,"adultOnly":true,"imageUrl":"","categoryId":1,"hiddenDays":[5]}},
       {"lane":501,"enabled":false,"capacity":9,"stock":5,"product":{"id":9,"code":"x","name":"Apagado","description":"","price":1,"adultOnly":false,"imageUrl":"","categoryId":null,"hiddenDays":[]}}
     ],"ackSales":[],"serverTime":"2026-12-08T19:00:00Z"}
    """.trimIndent()

    @Test fun catalogo_se_lee_y_respeta_dias_y_carriles_apagados() {
        val c = Catalog.parse(json)
        assertEquals("cuadricula", c.visual.layout)
        assertEquals(4, c.visual.maxCartItems)
        assertEquals(10, c.visual.idleSeconds) // minimo 10
        assertFalse(c.day.dark)
        assertEquals(LightsConfig(true, "rojo", 40, true, "01:30", "09:00"), c.lights)
        val lunes = c.visibleProducts(1).map { it.first.id to it.second }
        assertEquals(listOf(1 to 3, 4 to 3), lunes)
        assertEquals(listOf(1), c.visibleProducts(5).map { it.first.id }) // viernes: Oxbar oculto
        assertEquals(listOf(7, 8), c.availableOffers(1).map { it.id })
        assertTrue(c.availableOffers(5).isEmpty())
    }

    @Test fun cesta_aplica_oferta_automatica() {
        val c = Catalog.parse(json)
        val unit = { pid: Int -> c.product(pid)!!.price }
        val p = priceCart(mapOf(4 to 3, 1 to 1), unit, c.offers)
        assertEquals(20.0 + 12.0 + 5.0, p.total, 0.001)
        assertEquals(41.0, p.regular, 0.001)
        assertEquals(4.0, p.savings, 0.001)
        assertEquals(1, p.applied.values.single())
        // la oferta no automatica no se aplica sola
        assertEquals(17.0, priceCart(mapOf(4 to 1, 1 to 1), unit, c.offers).total, 0.001)
    }

    @Test fun descuento_por_cantidad_no_acumulable() {
        val c = Catalog.parse(json.replace("\"ads\":", "\"qtyDiscount\":{\"enabled\":true,\"tiers\":[{\"min\":2,\"pct\":5},{\"min\":3,\"pct\":10}]},\"ads\":"))
        val unit = { pid: Int -> c.product(pid)!!.price }
        // 2 productos sueltos: -5 %
        val two = priceCart(mapOf(1 to 1, 4 to 1), unit, c.offers, c.qtyDiscount)
        assertEquals(16.15, two.total, 0.001)
        assertEquals(5.0, two.qtyPct, 0.001)
        // 2 Oxbar: la oferta (20) gana al -5 % (22.80)
        val pack = priceCart(mapOf(4 to 2), unit, c.offers, c.qtyDiscount)
        assertEquals(20.0, pack.total, 0.001)
        assertEquals(0.0, pack.qtyPct, 0.001)
        // 3 Oxbar: oferta+1 = 32 ; -10 % = 32.40 -> sigue ganando la oferta
        assertEquals(32.0, priceCart(mapOf(4 to 3), unit, c.offers, c.qtyDiscount).total, 0.001)
        // 3 palitos: -10 %
        val (lines, total) = buildLines(c, mapOf(1 to 3))!!
        assertEquals(13.5, total, 0.001)
        assertEquals(13.5, lines.sumOf { it.price }, 0.001)
    }

    @Test fun packs_en_la_cesta() {
        val c = Catalog.parse(json)
        val pack8 = c.offers.first { it.id == 8 } // Palitos + Oxbar = 15 (no automatico)
        val packs = mapOf(pack8 to 1)
        val price = es.primeplug.vending.core.priceAll(c, mapOf(1 to 1), packs)
        assertEquals(20.0, price.total, 0.001) // 15 del pack + 5 de unos palitos sueltos
        val (lines, total) = buildLines(c, mapOf(1 to 1), null, packs)!!
        assertEquals(20.0, total, 0.001)
        assertEquals(3, lines.size)
        assertEquals(2, lines.count { it.offerId == 8 })
        // sin stock: 2 packs necesitan 2 palitos + 1 suelto = 3 (hay 3) y 2 Oxbar (hay 3) -> cabe
        assertNotNull(buildLines(c, mapOf(1 to 1), null, mapOf(pack8 to 2)))
        // 3 packs + 1 suelto = 4 palitos (solo hay 3) -> no cabe
        assertNull(buildLines(c, mapOf(1 to 1), null, mapOf(pack8 to 3)))
    }

    @Test fun packs_eligen_entre_productos_con_el_mismo_codigo() {
        // Dos vapers distintos (id 4 Mango y id 5 Fresa) con el mismo codigo 203, un carril cada uno
        val j = json.replace(
            "{\"lane\":303,\"enabled\":true,\"capacity\":9,\"stock\":2,\"product\":{\"id\":4,\"code\":\"203\",\"name\":\"Oxbar\"",
            "{\"lane\":303,\"enabled\":true,\"capacity\":9,\"stock\":2,\"product\":{\"id\":5,\"code\":\"203\",\"name\":\"Oxbar Fresa\"")
            .replace("\"hiddenDays\":[5]", "\"hiddenDays\":[]") // que no dependa del dia en que se ejecuta
        val c = Catalog.parse(j)
        assertTrue(c.variantLanes(4).isEmpty()) // como producto suelto: una tarjeta cada uno
        assertEquals(listOf(203, 303), c.packLanes(4, 1).map { it.lane })
        assertEquals("Oxbar Fresa", c.laneLabel(c.lanes.first { it.lane == 303 }))
        val pack8 = c.offers.first { it.id == 8 }
        // el pack lleva el producto 4, el cliente elige el carril 303 (Fresa)
        val (lines, _) = buildLines(c, emptyMap(), null, mapOf(pack8 to 1), mapOf(4 to listOf(303)))!!
        val vaper = lines.first { it.lane == 303 }
        assertEquals(5, vaper.productId)
        assertEquals("Oxbar Fresa", vaper.name)
        // suelto (sin pack) no puede salir del carril de otro producto
        assertNull(buildLines(c, mapOf(4 to 1), prefs = mapOf(4 to listOf(303))))
        // stock del pack = suma de los dos (1 + 2)
        assertEquals(3, c.packStock(4, 1))
    }

    @Test fun sabores_elegidos() {
        // Oxbar en 203 (Mango, 1 ud) y 303 (Fresa, 2 uds)
        val j = json.replace("\"lane\":203,\"enabled\":true,\"capacity\":9,\"stock\":1,", "\"lane\":203,\"enabled\":true,\"capacity\":9,\"stock\":1,\"variant\":\"Mango\",")
            .replace("\"lane\":303,\"enabled\":true,\"capacity\":9,\"stock\":2,", "\"lane\":303,\"enabled\":true,\"capacity\":9,\"stock\":2,\"variant\":\"Fresa\",")
        val c = Catalog.parse(j)
        assertEquals(listOf(203, 303), c.variantLanes(4).map { it.lane })
        assertTrue(c.variantLanes(1).isEmpty()) // palitos: un solo carril
        assertEquals("Mango", c.laneLabel(c.variantLanes(4)[0]))
        assertEquals("Palitos", c.laneLabel(c.lanes.first { it.lane == 101 })) // un solo carril: su nombre
        // quiere Mango: sale del 203 aunque el 303 tenga mas
        val (l1, _) = buildLines(c, mapOf(4 to 1), prefs = mapOf(4 to listOf(203)))!!
        assertEquals(listOf(203), l1.map { it.lane })
        // 2 de Mango: solo hay 1 -> no se puede
        assertNull(buildLines(c, mapOf(4 to 2), prefs = mapOf(4 to listOf(203, 203))))
        // Mango + sorpresa: 203 y 303
        val (l2, _) = buildLines(c, mapOf(4 to 2), prefs = mapOf(4 to listOf(203, es.primeplug.vending.core.ANY_LANE)))!!
        assertEquals(listOf(203, 303), l2.map { it.lane }.sorted())
        // en un pack (8 = palitos + Oxbar) con Fresa
        val pack8 = c.offers.first { it.id == 8 }
        val (l3, _) = buildLines(c, emptyMap(), null, mapOf(pack8 to 1), mapOf(4 to listOf(303)))!!
        assertEquals(303, l3.first { it.productId == 4 }.lane)
    }

    @Test fun lineas_reparten_precio_y_carriles() {
        val c = Catalog.parse(json)
        val (lines, total) = buildLines(c, mapOf(4 to 3))!!
        assertEquals(32.0, total, 0.001)
        assertEquals(3, lines.size)
        assertEquals(listOf(303, 303, 203), lines.map { it.lane }.sortedDescending()) // primero el de mas stock
        assertEquals(20.0, lines.filter { it.offerId == 7 }.sumOf { it.price }, 0.001)
        // oferta directa con precios desiguales: la suma cuadra al centimo
        val (l2, t2) = buildLines(c, emptyMap(), c.offers.first { it.id == 8 })!!
        assertEquals(15.0, t2, 0.001)
        assertEquals(listOf(4.41, 10.59), l2.map { it.price })
        // sin stock suficiente
        assertNull(buildLines(c, mapOf(4 to 4)))
        assertNull(buildLines(c, mapOf(9 to 1))) // carril apagado
    }

    class FakeMotor(private val dropTrays: Set<Int>) : MotorPort {
        override val events = LinkedBlockingQueue<MotorFrame>()
        val sent: MutableList<Int> = Collections.synchronizedList(mutableListOf())
        override fun send(data: ByteArray): Boolean {
            val tray = data[4].toInt() and 0xFF
            sent.add(tray)
            Thread {
                Thread.sleep(30)
                events.offer(Motor.parse(Motor.bytesOf(0xAA, 0x0B, 0x01, 0x02, tray, if (tray in dropTrays) 1 else 0, 0, 0, 0, 0, 0xBB)))
            }.start()
            return true
        }
    }

    class FakeMdb(private val approve: Boolean) : MdbPort {
        override val events = LinkedBlockingQueue<MdbEvent>()
        override val scale = 1
        override val decimals = 2
        val sent: MutableList<String> = Collections.synchronizedList(mutableListOf())
        override fun sendHex(hex: String): Boolean {
            sent.add(hex)
            if (hex.startsWith("1300")) Thread {
                Thread.sleep(30)
                events.offer(Mdb.interpret(if (approve) "1005" + hex.substring(4, 8) else "1006"))
            }.start()
            return true
        }
    }

    @Test fun pedido_todo_entregado_un_solo_cobro() {
        val c = Catalog.parse(json)
        val (lines, total) = buildLines(c, mapOf(1 to 1, 4 to 1))!!
        val m = FakeMotor(setOf(Motor.laneToTray(101), Motor.laneToTray(303)))
        val mdb = FakeMdb(true)
        val stages = mutableListOf<String>()
        val r = OrderRunner(m, mdb, log, motorTimeoutS = 1).apply { onStage = { s, i, n -> stages.add("$s $i/$n") } }.run(lines, total)
        assertEquals(SaleResult.OK, r.result)
        assertEquals(2, r.delivered)
        assertEquals(1, mdb.sent.count { it.startsWith("1300") })
        assertTrue(mdb.sent.any { it == Mdb.vendSuccess(999) })
        assertEquals(listOf("WAITING_PAYMENT 0/2", "DISPENSING 1/2", "DISPENSING 2/2"), stages)
    }

    @Test fun pedido_parcial_queda_para_devolver() {
        val c = Catalog.parse(json)
        val (lines, total) = buildLines(c, mapOf(1 to 1, 4 to 1))!!
        val mdb = FakeMdb(true)
        val r = OrderRunner(FakeMotor(setOf(Motor.laneToTray(101))), mdb, log, motorTimeoutS = 1).run(lines, total)
        assertEquals(SaleResult.OK, r.result)
        assertEquals(1, r.toRefund.size)
        assertEquals(12.0, r.toRefund.single().line.price, 0.001)
        assertTrue(r.toRefund.single().laneEmpty)
    }

    @Test fun sin_exigir_sensor_una_venta_ok_no_vacia_el_carril() {
        val c = Catalog.parse(json)
        val (lines, total) = buildLines(c, mapOf(1 to 1))!!
        // la placa responde drop=0 (sensor sin ver caida) pero no exigimos sensor
        val r = OrderRunner(FakeMotor(emptySet()), FakeMdb(true), log, motorTimeoutS = 1, requireDrop = false).run(lines, total)
        assertEquals(SaleResult.OK, r.result)
        assertFalse(r.lines.single().laneEmpty)
    }

    @Test fun pedido_sin_entregar_anula_cobro() {
        val c = Catalog.parse(json)
        val (lines, total) = buildLines(c, mapOf(1 to 2))!!
        val mdb = FakeMdb(true)
        val r = OrderRunner(FakeMotor(emptySet()), mdb, log, motorTimeoutS = 1).run(lines, total)
        assertEquals(SaleResult.DISPENSE_FAILED, r.result)
        assertTrue(mdb.sent.any { it == Mdb.vendFailure(999) })
        assertFalse(mdb.sent.any { it == Mdb.vendSuccess(999) })
    }

    @Test fun pedido_denegado_no_mueve_motores() {
        val c = Catalog.parse(json)
        val (lines, total) = buildLines(c, mapOf(1 to 1))!!
        val m = FakeMotor(setOf(Motor.laneToTray(101)))
        val r = OrderRunner(m, FakeMdb(false), log).run(lines, total)
        assertEquals(SaleResult.DENIED, r.result)
        assertTrue(m.sent.isEmpty())
    }

    @Test fun multivend_lo_que_no_cae_no_se_cobra() {
        val c = Catalog.parse(json)
        val (lines, total) = buildLines(c, mapOf(1 to 1, 4 to 1))!!
        val mdb = FakeMdb(true)
        // cae el 101 (palitos, 5 EUR) y no el 303 (Oxbar, 12 EUR)
        val r = OrderRunner(FakeMotor(setOf(Motor.laneToTray(101))), mdb, log, motorTimeoutS = 1, multiVend = true).run(lines, total)
        assertEquals(SaleResult.OK, r.result)
        assertEquals(2, mdb.sent.count { it.startsWith("1300") }) // un cobro por producto
        val oxbar = r.lines.first { it.line.productId == 4 }
        assertEquals(SaleResult.DISPENSE_FAILED, oxbar.result) // no cobrado
        assertTrue(r.toRefund.isEmpty()) // nada que devolver a mano
        val oxLane = oxbar.line.lane
        assertTrue(mdb.sent.contains(Mdb.vendFailure(oxLane)))
        assertTrue(mdb.sent.contains(Mdb.vendSuccess(101)))
        assertTrue(mdb.sent.last() == "1304")
    }

    @Test fun luces_bytes_y_horario() {
        assertEquals("F0 1E D0 00 CC", Leds.OFF.toHex())
        assertEquals("F0 1E D0 FF CC D2", Leds.on("rojo", 100).toHex())
        assertEquals("F0 1E D0 66 CC 4B", Leds.on("arcoiris", 40).toHex())
        assertEquals("F0 1E D0 FF CC 78 0F", Leds.on("marquesina1a", 100).toHex())
        val noche = LightsConfig(true, "rojo", 100, true, "01:30", "09:00")
        assertFalse(Leds.shouldBeOn(noche, 2 * 60))
        assertTrue(Leds.shouldBeOn(noche, 9 * 60))
        assertTrue(Leds.shouldBeOn(noche, 23 * 60))
        val cruzaMedianoche = noche.copy(offFrom = "23:00", offTo = "07:00")
        assertFalse(Leds.shouldBeOn(cruzaMedianoche, 23 * 60 + 30))
        assertFalse(Leds.shouldBeOn(cruzaMedianoche, 6 * 60))
        assertTrue(Leds.shouldBeOn(cruzaMedianoche, 12 * 60))
        assertEquals(Leds.OFF.toHex(), Leds.command(noche.copy(on = false), 12 * 60).toHex())
        assertEquals(Leds.OFF.toHex(), Leds.command(noche.copy(brightness = 0), 12 * 60).toHex())
        assertNotNull(Leds.MODES["rosa"])
    }
}
