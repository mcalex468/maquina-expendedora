# Máquina expendedora PRIMEPLUG

Software propio para la máquina VM-M04, sin depender de la app del fabricante.

| Carpeta | Qué es |
|---|---|
| `android/` | App que corre **dentro de la máquina** (placa Android ZC-3568D): pantalla de venta, cobro con Nayax y dispensado |
| `tools/` | Programas de Python para el portátil: `maquina_test.py` (pruebas) y `mvp_venta.py` (venta desde el portátil) |
| `docs/` | `hardware.md`: puertos, protocolos y cómo acceder por ADB |
| `web/` | Panel web (SaaS): inicio, stock de máquina, productos, categorías, pedidos, máquinas y usuarios. Next.js + Postgres (Neon) en Vercel |

## App Android

Cada vez que se sube código a `main`, GitHub compila la app y pasa los tests automáticamente.

### Descargar el APK
1. En GitHub, pestaña **Actions** → la última ejecución en verde de **App Android (APK)**.
2. Abajo, en **Artifacts**, descarga `maquina-expendedora-apk` (es un .zip).
3. Descomprímelo y copia `app-debug.apk` a la carpeta `platform-tools` del portátil.

### Instalar en la máquina (por WiFi)
1. En la app del fabricante: esquinas → **Module Setting → Software Manager → Software Close**.
2. Android **Settings → About tablet** → 7 toques en **Build number** (la app del fabricante desactiva las opciones de desarrollador al arrancar).
3. **Settings → System → Developer options → Wireless debugging**: actívalo y apunta la IP:puerto.
4. En PowerShell, dentro de `platform-tools`:
   ```
   .\adb connect 192.168.1.43:PUERTO
   .\adb install -r app-debug.apk
   .\adb shell monkey -p es.primeplug.vending -c android.intent.category.LAUNCHER 1
   ```
   `-r` instala encima de la versión anterior sin perder productos ni ventas.

### Uso
- **Administración:** toca 5 veces seguidas la esquina superior izquierda de la pantalla de venta → PIN (por defecto `1234`; cámbialo en Ajustes).
- Al instalar, todos los productos salen **AGOTADO** (stock 0) a propósito: entra en administración, revisa cada producto y su carril, y pulsa **Rellenar**.
- **Probar carril** mueve el motor sin cobrar; el resultado (caída 0/1) sale en **Ver registro**.
- **Volver a la app del fabricante**: cierra los puertos de esta app y abre la del fabricante. La máquina vuelve a funcionar como siempre.
- Solo se cobra si el sensor confirma que el producto ha caído. Si el motor gira y no cae nada, se anula el cobro y el carril se marca como AGOTADO.

### Dónde guarda los datos
`/sdcard/Android/data/es.primeplug.vending/files/`: `productos.json`, `config.json`, `ventas.csv` y `logs/`.

Para copiarlos al portátil:
```
.\adb pull /sdcard/Android/data/es.primeplug.vending/files/ copia-maquina
```

## Herramientas del portátil (`tools/`)
```
pip install pyserial
python maquina_test.py
```
Tests: `python tests/test_sim.py` y `python tests/test_reconnect.py`.

## Panel web (`web/`)

- Vercel: proyecto importado desde este repo con **Root Directory = `web`** y base de datos **Neon** conectada (variable `DATABASE_URL`).
- Las tablas se crean solas en el primer arranque. La primera vez, la web pide crear la cuenta de administrador (`/setup`) y carga los productos, categorías y la máquina.
- Fotos de productos: conectar un **Blob store** en Vercel (variable `BLOB_READ_WRITE_TOKEN`).
- La máquina se conecta con `POST /api/device/sync` y la clave que aparece en **Máquinas → (máquina) → Conexión de la app**.

Desarrollo local:
```
cd web
npm install
DATABASE_URL=postgres://usuario:clave@localhost:5432/primeplug npm run dev
```
