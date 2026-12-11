package es.primeplug.vending.protocol

import java.util.Calendar

/**
 * Zona MRZ de documentos de identidad (ICAO 9303): la banda de letras con <<< del dorso del DNI
 * o de la pagina de datos del pasaporte. El lector ZD6800R la manda como texto (115200 baudios).
 *
 * Solo se usa para saber la EDAD: no se guarda ni se envia ningun dato personal.
 */
object Mrz {
    data class Result(val birthYmd: Triple<Int, Int, Int>, val expiryYmd: Triple<Int, Int, Int>?, val format: String)

    /** Digito de control ICAO (pesos 7, 3, 1). */
    fun check(s: String): Int {
        val w = intArrayOf(7, 3, 1)
        var sum = 0
        for ((i, ch) in s.withIndex()) {
            val v = when (ch) {
                in '0'..'9' -> ch - '0'
                in 'A'..'Z' -> ch - 'A' + 10
                else -> 0 // '<'
            }
            sum += v * w[i % 3]
        }
        return sum % 10
    }

    private fun digitOk(field: String, d: Char) = d in '0'..'9' && check(field) == d - '0'

    private fun ymd(s: String, future: Boolean, nowYear: Int): Triple<Int, Int, Int>? {
        if (s.length != 6 || !s.all { it in '0'..'9' }) return null
        val yy = s.substring(0, 2).toInt()
        val mm = s.substring(2, 4).toInt()
        val dd = s.substring(4, 6).toInt()
        if (mm !in 1..12 || dd !in 1..31) return null
        val cur = nowYear % 100
        val century = nowYear - cur
        // nacimiento: si el ano "sale" en el futuro es del siglo pasado; caducidad: siempre hacia delante
        val year = if (future) century + yy + (if (yy < cur - 50) 100 else 0) else if (yy > cur) century - 100 + yy else century + yy
        return Triple(year, mm, dd)
    }

    /** Busca una MRZ valida en el texto que manda el lector (lineas pegadas o separadas). */
    fun parse(raw: String, nowYear: Int = Calendar.getInstance().get(Calendar.YEAR)): Result? {
        val s = raw.uppercase().filter { it in 'A'..'Z' || it in '0'..'9' || it == '<' }
        // TD1 (DNI, 3 x 30): linea 2 = nacimiento(6)+control, sexo, caducidad(6)+control
        for (start in s.indices) {
            if (start + 90 <= s.length && s[start] in "IAC") {
                val l2 = s.substring(start + 30, start + 60)
                val r = fromLine(l2, 0, nowYear, "TD1")
                if (r != null) return r
            }
            // TD3 (pasaporte, 2 x 44): linea 2 posiciones 13-19 y 21-27
            if (start + 88 <= s.length && s[start] == 'P') {
                val l2 = s.substring(start + 44, start + 88)
                val r = fromLine(l2, 13, nowYear, "TD3")
                if (r != null) return r
            }
            // TD2 (2 x 36)
            if (start + 72 <= s.length && s[start] in "IAC") {
                val l2 = s.substring(start + 36, start + 72)
                val r = fromLine(l2, 13, nowYear, "TD2")
                if (r != null) return r
            }
        }
        return null
    }

    private fun fromLine(l: String, off: Int, nowYear: Int, fmt: String): Result? {
        if (l.length < off + 15) return null
        val birth = l.substring(off, off + 6)
        val sex = l[off + 7]
        val exp = l.substring(off + 8, off + 14)
        if (!digitOk(birth, l[off + 6]) || sex !in "MF<X") return null
        val b = ymd(birth, false, nowYear) ?: return null
        val e = if (digitOk(exp, l[off + 14])) ymd(exp, true, nowYear) else null
        return Result(b, e, fmt)
    }

    /** Edad cumplida en una fecha. */
    fun age(birth: Triple<Int, Int, Int>, today: Calendar): Int {
        val y = today.get(Calendar.YEAR)
        val m = today.get(Calendar.MONTH) + 1
        val d = today.get(Calendar.DAY_OF_MONTH)
        var a = y - birth.first
        if (m < birth.second || (m == birth.second && d < birth.third)) a--
        return a
    }

    fun expired(exp: Triple<Int, Int, Int>?, today: Calendar): Boolean {
        if (exp == null) return false
        val t = today.get(Calendar.YEAR) * 10000 + (today.get(Calendar.MONTH) + 1) * 100 + today.get(Calendar.DAY_OF_MONTH)
        return exp.first * 10000 + exp.second * 100 + exp.third < t
    }
}
