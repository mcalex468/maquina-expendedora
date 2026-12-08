# Mapa de hardware de la máquina VM-M04 (confirmado el 8-dic-2026)

## Placa Android
- Modelo: ZC-3568D (Rockchip RK3568), Android 11, compilación `userdebug` (ro.debuggable=1), `su` en /system/xbin/su
- 4 GB de RAM, 32 GB de eMMC, pantalla vertical 1080x1920
- Internet: SIM Orange/Lebara (4G) y WiFi opcional
- App del fabricante: `com.csm.vending`. Otras apps instaladas: com.bjw.ComAssistant, com.tonglai.lighttest, ES File Explorer
- Todos los /dev/ttyS* y /dev/ttyUSB* tienen permisos 777: cualquier app puede abrirlos sin root
- ttyUSB0-3: probablemente el módem 4G

## Puertos serie (según Module Setting de la app del fabricante)

| Función | Puerto | Baudios | Notas |
|---|---|---|---|
| Placa de motores (Dispenser, modelo "SH") | /dev/ttyS5 | 9600 | Protocolo AA..BB |
| Adaptador MDB Wafer (Nayax) | /dev/ttyS9 | 9600 | Protocolo ASCII-hex de Wafer |
| Segundo dispensador | /dev/ttyS2 | 9600 | Desactivado (el dispositivo no existe) |
| Cashless | - | - | Nayax "NYX", MDB nivel 3, va por el adaptador Wafer |

## Protocolo de la placa de motores (9600 8N1)
- Carril visible -> bandeja: `(fila - 1) * 10 + columna`. Confirmado: 203 -> 13, 403 -> 33.
- Dispensar: `AA 06 01 01 [bandeja] [timeout_s] BB`
- Respuesta: `AA 0B 01 02 [bandeja] [caida] 00 00 00 00 BB`. `02` = OK, `03` = error; `caida = 1` significa que el sensor vio caer el producto.
- Heartbeat de la placa cada ~5 s: `AA 06 03 01 [10 sensores] BB`. Respuesta del host: `AA 06 03 02 00 BB`.

## Protocolo del adaptador MDB Wafer (Nayax, cashless 10h)
- Iniciar: `110003000000`, `1101FFFF0000`, `17004E45...0005`, `170400000020`, `1401`
- Pedir cobro: `1300` + importe (4 hex) + producto (4 hex). Ej.: 1,00 EUR del carril 103 = `130000640067`
- Respuestas del lector: `1005xxxx` aprobada, `1006` denegada, `1004` pide cancelar, `1007` fin de sesión
- Tras dispensar: `1302` + producto si cayó (cobra) o `1303` + producto si no (anula). Después `1304`.
- Venta completa probada el 8-dic-2026: 1300 -> 05 -> dispensar (caída=1) -> 1302 -> 1304 -> 07.

## Acceso ADB
- Por WiFi (Wireless debugging, emparejado con el portátil). El OTG por cable no sirve porque está en modo host.
- La app del fabricante desactiva las opciones de desarrollador al arrancar: hay que volver a activarlas
  (7 toques en "Build number") y reactivar Wireless debugging. El puerto cambia cada vez.
