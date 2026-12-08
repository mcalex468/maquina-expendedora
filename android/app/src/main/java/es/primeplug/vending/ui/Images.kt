package es.primeplug.vending.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import android.widget.ImageView
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import es.primeplug.vending.data.SyncManager
import java.util.concurrent.Executors

/** Carga imagenes de la web desde el disco (las descarga la primera vez) con cache en memoria. */
object Images {
    private val mem = object : LruCache<String, Bitmap>(48 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }
    private val pool = Executors.newFixedThreadPool(2)
    private val main = Handler(Looper.getMainLooper())

    fun load(view: ImageView, url: String, sync: SyncManager?, maxPx: Int = 900) {
        view.tag = url
        if (url.isBlank() || sync == null) {
            view.setImageDrawable(null)
            return
        }
        mem.get(url)?.let { view.setImageBitmap(it); return }
        view.setImageDrawable(null)
        pool.execute {
            val file = sync.localMedia(url) ?: sync.fetchMedia(url) ?: return@execute
            val bmp = decode(file.path, maxPx) ?: return@execute
            mem.put(url, bmp)
            main.post { if (view.tag == url) view.setImageBitmap(bmp) }
        }
    }

    private fun decode(path: String, maxPx: Int): Bitmap? = try {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, o)
        var sample = 1
        while (o.outWidth / (sample * 2) >= maxPx || o.outHeight / (sample * 2) >= maxPx) sample *= 2
        BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
    } catch (e: Exception) {
        null
    }

    /** Codigo QR (para el enlace de resenas). */
    fun qr(text: String, size: Int, dark: Int, light: Int = Color.TRANSPARENT): Bitmap? = try {
        val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, size, size, mapOf(EncodeHintType.MARGIN to 0))
        val px = IntArray(size * size) { i -> if (m.get(i % size, i / size)) dark else light }
        Bitmap.createBitmap(px, size, size, Bitmap.Config.ARGB_8888)
    } catch (e: Exception) {
        null
    }
}
