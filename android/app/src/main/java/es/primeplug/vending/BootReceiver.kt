package es.primeplug.vending

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import es.primeplug.vending.ui.MainActivity

/**
 * Al encender la maquina abre nuestra app (si esta activado en Ajustes).
 * Se abre a los 20 s y otra vez a los 60 s, por si la app del fabricante se pone delante al arrancar.
 * En Android 10+ hace falta el permiso "mostrar sobre otras apps" (appops SYSTEM_ALERT_WINDOW allow).
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        if (!Machine.store.config.autoStart) {
            Machine.log.log("APP", "Encendido: arranque automático desactivado")
            return
        }
        Machine.log.log("APP", "Máquina encendida: abriendo la app de venta")
        val main = Handler(Looper.getMainLooper())
        for (delay in listOf(20_000L, 60_000L)) {
            main.postDelayed({
                if (!Machine.store.config.autoStart || Machine.manufacturerRequested) return@postDelayed
                try {
                    app.startActivity(Intent(app, MainActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
                } catch (e: Exception) {
                    Machine.log.log("APP", "No se pudo abrir al encender: ${e.message}")
                }
            }, delay)
        }
    }
}
