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

## Tira LED (controlador TongLai "JJLED Strip Controller")

Sacado de la app del fabricante `com.tonglai.lighttest` (V1.0). Esa app habla por un adaptador **USB-TTL** (usb-serial-for-android: CH34x/CP21xx/FTDI/PL2303), a 9600 8N1 por defecto. En otra máquina (vídeo CELLMATE) el mismo controlador iba por TTL directo en `/dev/ttyS3`.

**En nuestra VM-M04 (PRIMEPLUG): `/dev/ttyS0`, 9600 8N1, TTL directo. Probado 08/12/2026: `F0 1E D0 00 CC` las apaga y `D0 FF CC D2` las enciende en rojo.** (ttyS3 no responde; no hay adaptador USB-serie en la placa.)

Comandos (1 byte, el nibble alto es el complemento del bajo):

| Acción | Byte |
|---|---|
| Rojo | D2 |
| Blanco | E1 |
| Verde | C3 |
| Azul | B4 |
| Rosa claro | A5 |
| Azul hielo | 96 |
| Amarillo | 87 |
| Flujo 1 | 78 |
| Flujo 2 | 69 |
| Parar flujo | F0 |
| Respiración ON | 0F |
| Respiración OFF | 1E |
| Respiración arcoíris | 4B |
| Respiración multicolor | 3C |

Marquesina (2 bytes): 1A `78 0F`, 1B `0F 78`, 2A `69 0F`, 2B `0F 69`, parar `F0 1E`.
Brillo (3 bytes): `D0 xx CC`, xx = 00 (mínimo) … FF (máximo). **Apagar = `F0 1E` + `D0 00 CC`**; encender = `D0 FF CC` + color.
