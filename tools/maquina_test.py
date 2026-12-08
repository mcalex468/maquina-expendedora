# -*- coding: utf-8 -*-
"""
Programa de pruebas - Maquina expendedora VM-M04 (fase 0 + demo de venta)

Controla desde un portatil:
  - Placa de motores (protocolo AA ... BB, 9600 8N1)
  - Adaptador MDB-RS232 de Wafer con lector Nayax (9600 8N1)

Requisitos (Windows):
  1) Python 3 de python.org (marcar "Add python.exe to PATH" al instalar)
  2) En una consola:  pip install pyserial
  3) Ejecutar:        python maquina_test.py

Todo lo que pasa por los cables se guarda en un fichero log_maquina_FECHA.txt
junto a este programa. Ese fichero es el que hay que enviar para analizarlo.
"""

import os
import queue
import threading
import time
from datetime import datetime

# ---------------------------------------------------------------------------
# PROTOCOLO PLACA DE MOTORES
# ---------------------------------------------------------------------------

HEAD, TAIL = 0xAA, 0xBB
TYPE_DELIVER, TYPE_RELAY, TYPE_HEARTBEAT = 0x01, 0x02, 0x03
SYM_CMD, SYM_OK, SYM_ERR, SYM_RECEIVED = 0x01, 0x02, 0x03, 0x00

# El documento del fabricante es incoherente con el byte de longitud.
# Probamos varias variantes de la orden de dispensar hasta ver cual responde.
DELIVER_VARIANTS = {
    "A: AA 06 01 01 BANDEJA TIMEOUT BB (literal del PDF)": "a",
    "B: AA 07 01 01 BANDEJA TIMEOUT BB (longitud corregida)": "b",
    "C: AA 06 01 01 BANDEJA BB (sin timeout)": "c",
}


def lane_to_tray(lane: int) -> int:
    """Carril visible (101..510) -> numero de bandeja interno (1..100).
    Hipotesis: fila = centenas, columna = unidades; 10 columnas por fila.
    101 -> 1, 110 -> 10, 201 -> 11, 510 -> 50.  A CONFIRMAR EN LA FASE 0."""
    row, col = divmod(lane, 100)
    if not (1 <= row <= 10 and 1 <= col <= 10):
        raise ValueError("Carril fuera de rango (ej. 101..510)")
    return (row - 1) * 10 + col


def build_deliver(tray: int, timeout_s: int = 10, variant: str = "a") -> bytes:
    if not 1 <= tray <= 100:
        raise ValueError("Bandeja debe estar entre 1 y 100")
    if variant == "a":
        return bytes([HEAD, 0x06, TYPE_DELIVER, SYM_CMD, tray, timeout_s & 0xFF, TAIL])
    if variant == "b":
        return bytes([HEAD, 0x07, TYPE_DELIVER, SYM_CMD, tray, timeout_s & 0xFF, TAIL])
    if variant == "c":
        return bytes([HEAD, 0x06, TYPE_DELIVER, SYM_CMD, tray, TAIL])
    raise ValueError("Variante desconocida")


def build_heartbeat_reply() -> bytes:
    return bytes([HEAD, 0x06, TYPE_HEARTBEAT, SYM_OK, 0x00, TAIL])


class MotorFrameParser:
    """Separa el flujo de bytes en tramas AA ... BB."""

    def __init__(self):
        self.buf = bytearray()

    def feed(self, data: bytes):
        frames = []
        for b in data:
            if not self.buf:
                if b == HEAD:
                    self.buf.append(b)
                continue
            self.buf.append(b)
            if b == TAIL and len(self.buf) >= 5:
                frames.append(bytes(self.buf))
                self.buf.clear()
            elif len(self.buf) > 40:  # basura, reiniciar
                self.buf.clear()
        return frames


def describe_motor_frame(f: bytes) -> dict:
    d = {"raw": f.hex(" ").upper(), "type": None, "kind": "desconocida"}
    if len(f) < 5:
        return d
    t, s = f[2], f[3]
    d["type"], d["symbol"] = t, s
    if t == TYPE_DELIVER:
        tray = f[4] if len(f) > 5 else None
        drop = f[5] if len(f) > 6 else None
        d.update(tray=tray, drop=drop)
        d["kind"] = {SYM_RECEIVED: "dispensar: orden recibida",
                     SYM_OK: "dispensar: OK",
                     SYM_ERR: "dispensar: ERROR",
                     SYM_CMD: "dispensar: eco de la orden"}.get(s, "dispensar: ?")
    elif t == TYPE_HEARTBEAT:
        d["kind"] = "heartbeat de la placa" if s == SYM_CMD else "heartbeat respuesta"
        d["sensors"] = list(f[4:-1])
    elif t == TYPE_RELAY:
        d["kind"] = "rele"
    return d


# ---------------------------------------------------------------------------
# PROTOCOLO ADAPTADOR MDB-RS232 (lector Nayax = cashless, direccion 10h)
# ---------------------------------------------------------------------------

MDB_CMDS = {
    "config": "110003000000",          # config del lector (VMC nivel 3)
    "minmax": "1101FFFF0000",          # precio max/min
    "request_id": "17004E4543303030303030303030303030302020202020204B5245412020200005",
    "always_idle": "170400000020",     # permite elegir producto antes de pasar tarjeta
    "enable": "1401",
    "disable": "1400",
    "cancel_reading": "1402",
    "vend_cancel": "1301",
    "session_complete": "1304",
}


def build_vend_request(price_units: int, item: int) -> str:
    return "1300%04X%04X" % (price_units & 0xFFFF, item & 0xFFFF)


def build_vend_success(item: int) -> str:
    return "1302%04X" % (item & 0xFFFF)


def build_vend_failure(item: int) -> str:
    # MDB 13 03 = VEND FAILURE -> el lector anula/devuelve el cobro
    return "1303%04X" % (item & 0xFFFF)


_HEXCHARS = set(b"0123456789abcdefABCDEF \r\n")


def normalize_mdb(data: bytes) -> str:
    """El manual mezcla datos binarios y texto ASCII-hex. Devolvemos siempre
    una cadena HEX en mayusculas sin espacios."""
    if data and all(c in _HEXCHARS for c in data):
        txt = data.decode("ascii").replace(" ", "").replace("\r", "").replace("\n", "")
        if len(txt) % 2 == 0 and txt:
            return txt.upper()
    return data.hex().upper()


CASHLESS_EVENTS = {
    "00": "just reset / ACK",
    "01": "datos de configuracion",
    "02": "display request",
    "03": "inicio de sesion (tarjeta detectada)",
    "04": "el lector pide cancelar la sesion",
    "05": "VENTA APROBADA",
    "06": "VENTA DENEGADA",
    "07": "fin de sesion",
    "08": "cancelado",
    "09": "datos de identificacion",
    "0A": "error del lector",
    "0B": "comando fuera de secuencia",
}


def interpret_mdb(hexstr: str) -> dict:
    """Interpreta un mensaje del adaptador. Los datos espontaneos del lector
    llevan delante la direccion 10; las respuestas a comandos no."""
    r = {"hex": hexstr, "source": "?", "event": None, "text": ""}
    h = hexstr
    if h.startswith("10") and len(h) >= 4:
        r["source"] = "lector (espontaneo)"
        h = h[2:]
    elif h.startswith("30") and len(h) >= 4:
        r["source"] = "billetero"
        r["text"] = "dato de billetero"
        return r
    elif h.startswith("08") and len(h) >= 4:
        r["source"] = "monedero"
        r["text"] = "dato de monedero"
        return r
    else:
        r["source"] = "respuesta"
    code = h[:2]
    r["event"] = code
    r["text"] = CASHLESS_EVENTS.get(code, "?")
    if code == "05" and len(h) >= 6:
        r["amount_units"] = int(h[2:6], 16)
    if code == "01" and len(h) >= 12:
        # 01 NIVEL PAIS(2) ESCALA DECIMALES ...
        try:
            r["level"] = int(h[2:4], 16)
            r["country"] = h[4:8]
            r["scale"] = int(h[8:10], 16) or 1
            r["decimals"] = int(h[10:12], 16)
        except ValueError:
            pass
    if code == "FF":
        r["text"] = "sin respuesta (dispositivo ocupado), reenviar"
    return r


def euros_to_units(euros: float, scale: int, decimals: int) -> int:
    return int(round(euros * (10 ** decimals) / max(scale, 1)))


def units_to_euros(units: int, scale: int, decimals: int) -> float:
    return units * max(scale, 1) / (10 ** decimals)


# ---------------------------------------------------------------------------
# ENLACES SERIE (hilo lector + cola de eventos)
# ---------------------------------------------------------------------------

class Logger:
    def __init__(self, folder):
        name = datetime.now().strftime("log_maquina_%Y%m%d_%H%M%S.txt")
        self.path = os.path.join(folder, name)
        self.lock = threading.Lock()
        self.listeners = []

    def __call__(self, who, msg):
        line = "%s [%s] %s" % (datetime.now().strftime("%H:%M:%S.%f")[:-3], who, msg)
        with self.lock:
            with open(self.path, "a", encoding="utf-8") as fh:
                fh.write(line + "\n")
        for cb in self.listeners:
            cb(line)


class MotorLink:
    RECONNECT_EVERY = 2.0  # s entre intentos de reconexion

    def __init__(self, port_obj, log, auto_heartbeat=True, reopen=None):
        self.port = port_obj
        self.log = log
        self.auto_hb = auto_heartbeat
        self.reopen = reopen          # funcion que vuelve a abrir el puerto
        self.parser = MotorFrameParser()
        self.events = queue.Queue()
        self.alive = True
        self.connected = True
        self.last_sensors = None
        threading.Thread(target=self._reader, daemon=True).start()

    def send(self, data: bytes) -> bool:
        """Envia; devuelve False si el puerto no esta disponible (no lanza excepcion)."""
        if not self.connected:
            self.log("MOTOR", "AVISO: orden no enviada, placa desconectada")
            return False
        self.log("MOTOR >>", data.hex(" ").upper())
        try:
            self.port.write(data)
            return True
        except Exception as e:
            self.log("MOTOR", "AVISO: error al enviar (%s)" % e)
            self.connected = False
            return False

    def _lost(self, e):
        self.connected = False
        self.log("MOTOR", "AVISO: placa desconectada (%s). Reintentando cada %.0f s..."
                 % (e, self.RECONNECT_EVERY))
        try:
            self.port.close()
        except Exception:
            pass

    def _reconnect(self) -> bool:
        """Intenta reabrir el puerto hasta que vuelva o se cierre el enlace."""
        while self.alive and self.reopen:
            time.sleep(self.RECONNECT_EVERY)
            try:
                self.port = self.reopen()
                self.parser = MotorFrameParser()
                self.connected = True
                self.log("MOTOR", "AVISO: placa reconectada")
                return True
            except Exception:
                continue
        return False

    def _reader(self):
        while self.alive:
            if not self.connected:
                if not self._reconnect():
                    break
                continue
            try:
                data = self.port.read(64)
            except Exception as e:  # puerto perdido (USB movido, cable suelto...)
                self._lost(e)
                continue
            if not data:
                continue
            for f in self.parser.feed(data):
                d = describe_motor_frame(f)
                extra = ""
                if d.get("tray") is not None:
                    extra = " | bandeja=%s caida=%s" % (d["tray"], d["drop"])
                if d.get("sensors") is not None:
                    extra = " | sensores=%s" % d["sensors"]
                    if d["sensors"] == self.last_sensors:
                        extra += " (sin cambios)"
                    self.last_sensors = d["sensors"]
                self.log("MOTOR <<", "%s  -> %s%s" % (d["raw"], d["kind"], extra))
                if d["type"] == TYPE_HEARTBEAT and d.get("symbol") == SYM_CMD and self.auto_hb:
                    self.send(build_heartbeat_reply())
                self.events.put(d)

    def close(self):
        self.alive = False
        try:
            self.port.close()
        except Exception:
            pass


class MdbLink:
    IDLE_GAP = 0.08  # s sin datos = fin de mensaje

    def __init__(self, port_obj, log):
        self.port = port_obj
        self.log = log
        self.events = queue.Queue()
        self.alive = True
        self.scale, self.decimals = 1, 2
        threading.Thread(target=self._reader, daemon=True).start()

    def send_hex(self, hexstr: str):
        hexstr = hexstr.replace(" ", "").upper()
        self.log("NAYAX >>", hexstr)
        self.port.write(bytes.fromhex(hexstr))

    def _reader(self):
        buf = bytearray()
        last = time.time()
        while self.alive:
            try:
                data = self.port.read(64)
            except Exception as e:
                self.log("NAYAX", "error de lectura: %s" % e)
                break
            now = time.time()
            if data:
                buf.extend(data)
                last = now
                # separar por CRLF si viene como texto
                while b"\n" in buf:
                    line, _, rest = bytes(buf).partition(b"\n")
                    buf = bytearray(rest)
                    if line.strip():
                        self._emit(line + b"\n")
            elif buf and now - last > self.IDLE_GAP:
                self._emit(bytes(buf))
                buf.clear()

    def _emit(self, raw: bytes):
        hx = normalize_mdb(raw)
        r = interpret_mdb(hx)
        if "scale" in r:
            self.scale, self.decimals = r["scale"], r["decimals"]
        extra = ""
        if "amount_units" in r:
            extra = " | importe=%.2f" % units_to_euros(r["amount_units"], self.scale, self.decimals)
        if "scale" in r:
            extra = " | nivel=%s pais=%s escala=%s decimales=%s" % (
                r.get("level"), r.get("country"), r["scale"], r["decimals"])
        self.log("NAYAX <<", "%s  (bruto: %s) -> %s: %s%s" % (
            hx, raw.hex(" ").upper(), r["source"], r["text"], extra))
        self.events.put(r)

    def close(self):
        self.alive = False
        try:
            self.port.close()
        except Exception:
            pass


def drain(q):
    try:
        while True:
            q.get_nowait()
    except queue.Empty:
        pass


def wait_for(q, predicate, timeout):
    end = time.time() + timeout
    while time.time() < end:
        try:
            ev = q.get(timeout=0.2)
        except queue.Empty:
            continue
        if predicate(ev):
            return ev
    return None


def run_sale(motor: MotorLink, mdb: MdbLink, lane: int, euros: float, log,
             variant="a", motor_timeout=10, require_drop=True, pay_timeout=60):
    """Venta completa: pedir cobro -> esperar aprobacion -> dispensar -> cerrar."""
    item = lane
    tray = lane_to_tray(lane)
    units = euros_to_units(euros, mdb.scale, mdb.decimals)
    log("VENTA", "Carril %d (bandeja %d), %.2f EUR = %d unidades MDB" % (lane, tray, euros, units))
    drain(mdb.events)
    mdb.send_hex(build_vend_request(units, item))
    log("VENTA", "Esperando pago en el Nayax (hasta %ds)..." % pay_timeout)
    ev = wait_for(mdb.events, lambda e: e.get("event") in ("05", "06", "04", "07", "08"), pay_timeout)
    if ev is None:
        log("VENTA", "Sin respuesta de pago. Cancelando.")
        mdb.send_hex(MDB_CMDS["vend_cancel"])
        return "timeout_pago"
    if ev["event"] != "05":
        log("VENTA", "Pago NO aprobado (%s). Fin." % ev["text"])
        mdb.send_hex(MDB_CMDS["session_complete"])
        return "denegado"
    log("VENTA", "Pago aprobado. Dispensando...")
    drain(motor.events)
    sent = motor.send(build_deliver(tray, motor_timeout, variant))
    res = None
    if sent:
        res = wait_for(motor.events,
                       lambda e: e.get("type") == TYPE_DELIVER and e.get("symbol") in (SYM_OK, SYM_ERR),
                       motor_timeout + 5)
    ok = res is not None and res["symbol"] == SYM_OK and (res.get("drop") == 1 or not require_drop)
    if ok:
        log("VENTA", "Producto entregado. Confirmando cobro.")
        mdb.send_hex(build_vend_success(item))
        result = "ok"
    else:
        log("VENTA", "Fallo al dispensar (%s). Anulando cobro." %
            ("sin respuesta de la placa" if res is None else res["kind"]))
        mdb.send_hex(build_vend_failure(item))
        result = "fallo_dispensado"
    time.sleep(0.5)
    mdb.send_hex(MDB_CMDS["session_complete"])
    return result


# ---------------------------------------------------------------------------
# INTERFAZ GRAFICA
# ---------------------------------------------------------------------------

def main():
    import tkinter as tk
    from tkinter import ttk, messagebox
    import serial
    from serial.tools import list_ports

    folder = os.path.dirname(os.path.abspath(__file__))
    log = Logger(folder)
    uiq = queue.Queue()
    log.listeners.append(uiq.put)

    state = {"motor": None, "mdb": None}

    root = tk.Tk()
    root.title("Pruebas maquina VM-M04  |  log: " + os.path.basename(log.path))
    root.geometry("1100x760")

    def ports():
        return [p.device + " - " + (p.description or "") for p in list_ports.comports()]

    def port_name(sel):
        return sel.split(" - ")[0].strip()

    # ---- fila de conexion
    conn = ttk.LabelFrame(root, text="1. Conexion (9600 baudios, 8N1)")
    conn.pack(fill="x", padx=8, pady=4)

    motor_port = tk.StringVar()
    mdb_port = tk.StringVar()
    cb_m = ttk.Combobox(conn, textvariable=motor_port, width=40, values=ports())
    cb_n = ttk.Combobox(conn, textvariable=mdb_port, width=40, values=ports())
    ttk.Label(conn, text="Placa motores:").grid(row=0, column=0, sticky="w")
    cb_m.grid(row=0, column=1, padx=4)
    ttk.Label(conn, text="Nayax (MDB):").grid(row=1, column=0, sticky="w")
    cb_n.grid(row=1, column=1, padx=4)

    def refresh():
        v = ports()
        cb_m["values"] = v
        cb_n["values"] = v
        log("APP", "Puertos detectados: %s" % (v or "ninguno"))

    def open_port(sel):
        return serial.Serial(port_name(sel), 9600, bytesize=8, parity="N",
                             stopbits=1, timeout=0.05)

    auto_hb = tk.BooleanVar(value=True)

    def connect_motor():
        try:
            if state["motor"]:
                state["motor"].close()
            pname = motor_port.get()
            state["motor"] = MotorLink(open_port(pname), log, auto_hb.get(),
                                       reopen=lambda: open_port(pname))
            log("APP", "Placa de motores conectada en %s" % port_name(motor_port.get()))
        except Exception as e:
            messagebox.showerror("Error", str(e))

    def connect_mdb():
        try:
            if state["mdb"]:
                state["mdb"].close()
            state["mdb"] = MdbLink(open_port(mdb_port.get()), log)
            log("APP", "Adaptador Nayax conectado en %s" % port_name(mdb_port.get()))
        except Exception as e:
            messagebox.showerror("Error", str(e))

    ttk.Button(conn, text="Conectar motores", command=connect_motor).grid(row=0, column=2, padx=4)
    ttk.Button(conn, text="Conectar Nayax", command=connect_mdb).grid(row=1, column=2, padx=4)
    ttk.Button(conn, text="Actualizar puertos", command=refresh).grid(row=0, column=3, rowspan=2, padx=4)
    ttk.Checkbutton(conn, text="Responder heartbeat automaticamente",
                    variable=auto_hb,
                    command=lambda: state["motor"] and setattr(state["motor"], "auto_hb", auto_hb.get())
                    ).grid(row=0, column=4, padx=8)

    mid = ttk.Frame(root)
    mid.pack(fill="x", padx=8)

    # ---- panel motores
    pm = ttk.LabelFrame(mid, text="2. Placa de motores")
    pm.pack(side="left", fill="both", expand=True, padx=(0, 4), pady=4)
    lane = tk.StringVar(value="101")
    tray_direct = tk.StringVar(value="")
    tmo = tk.StringVar(value="10")
    variant = tk.StringVar(value=list(DELIVER_VARIANTS)[0])
    ttk.Label(pm, text="Carril (101..510):").grid(row=0, column=0, sticky="w")
    ttk.Entry(pm, textvariable=lane, width=8).grid(row=0, column=1, sticky="w")
    ttk.Label(pm, text="o bandeja directa (1..100):").grid(row=1, column=0, sticky="w")
    ttk.Entry(pm, textvariable=tray_direct, width=8).grid(row=1, column=1, sticky="w")
    ttk.Label(pm, text="Timeout motor (s):").grid(row=2, column=0, sticky="w")
    ttk.Entry(pm, textvariable=tmo, width=8).grid(row=2, column=1, sticky="w")
    ttk.Label(pm, text="Formato orden:").grid(row=3, column=0, sticky="w")
    ttk.Combobox(pm, textvariable=variant, values=list(DELIVER_VARIANTS), width=52,
                 state="readonly").grid(row=3, column=1, columnspan=2, sticky="w")

    def need(key):
        if not state[key]:
            messagebox.showwarning("Aviso", "Conecta primero %s" %
                                   ("la placa de motores" if key == "motor" else "el Nayax"))
            return None
        return state[key]

    def dispense():
        m = need("motor")
        if not m:
            return
        try:
            t = int(tray_direct.get()) if tray_direct.get().strip() else lane_to_tray(int(lane.get()))
            if not m.send(build_deliver(t, int(tmo.get()), DELIVER_VARIANTS[variant.get()])):
                messagebox.showwarning("Placa desconectada",
                    "La placa no esta conectada. Espera a que el registro diga 'placa reconectada'.")
        except Exception as e:
            messagebox.showerror("Error", str(e))

    ttk.Button(pm, text="DISPENSAR", command=dispense).grid(row=4, column=0, pady=6, sticky="w")
    hex_m = tk.StringVar()
    ttk.Label(pm, text="Enviar HEX libre:").grid(row=5, column=0, sticky="w")
    ttk.Entry(pm, textvariable=hex_m, width=40).grid(row=5, column=1, sticky="w")

    def send_hex_m():
        m = need("motor")
        if m:
            try:
                m.send(bytes.fromhex(hex_m.get()))
            except Exception as e:
                messagebox.showerror("Error", str(e))

    ttk.Button(pm, text="Enviar", command=send_hex_m).grid(row=5, column=2)

    # ---- panel nayax
    pn = ttk.LabelFrame(mid, text="3. Nayax (adaptador MDB)")
    pn.pack(side="left", fill="both", expand=True, padx=(4, 0), pady=4)

    def mdb_cmd(key_or_hex):
        n = need("mdb")
        if n:
            n.send_hex(MDB_CMDS.get(key_or_hex, key_or_hex))

    def init_seq():
        n = need("mdb")
        if not n:
            return

        def job():
            for k in ("config", "minmax", "request_id", "always_idle", "enable"):
                n.send_hex(MDB_CMDS[k])
                time.sleep(1.5)
            log("APP", "Secuencia de inicio enviada. El Nayax deberia quedar listo.")
        threading.Thread(target=job, daemon=True).start()

    btns = [("Iniciar lector (secuencia completa)", init_seq),
            ("Activar (1401)", lambda: mdb_cmd("enable")),
            ("Desactivar (1400)", lambda: mdb_cmd("disable")),
            ("Cancelar venta (1301)", lambda: mdb_cmd("vend_cancel")),
            ("Fin de sesion (1304)", lambda: mdb_cmd("session_complete"))]
    for i, (t, f) in enumerate(btns):
        ttk.Button(pn, text=t, command=f).grid(row=i // 2, column=i % 2, sticky="we", padx=3, pady=2)

    price = tk.StringVar(value="1.00")
    item = tk.StringVar(value="101")
    ttk.Label(pn, text="Precio (EUR):").grid(row=3, column=0, sticky="w")
    ttk.Entry(pn, textvariable=price, width=8).grid(row=3, column=1, sticky="w")
    ttk.Label(pn, text="N. producto:").grid(row=4, column=0, sticky="w")
    ttk.Entry(pn, textvariable=item, width=8).grid(row=4, column=1, sticky="w")

    def vend_req():
        n = need("mdb")
        if n:
            u = euros_to_units(float(price.get().replace(",", ".")), n.scale, n.decimals)
            n.send_hex(build_vend_request(u, int(item.get())))

    ttk.Button(pn, text="Pedir cobro (1300)", command=vend_req).grid(row=5, column=0, sticky="we", padx=3)
    ttk.Button(pn, text="Venta OK (1302)",
               command=lambda: mdb_cmd(build_vend_success(int(item.get())))).grid(row=5, column=1, sticky="we", padx=3)
    ttk.Button(pn, text="Venta fallida (1303)",
               command=lambda: mdb_cmd(build_vend_failure(int(item.get())))).grid(row=6, column=0, sticky="we", padx=3)
    hex_n = tk.StringVar()
    ttk.Entry(pn, textvariable=hex_n, width=30).grid(row=7, column=0, sticky="w", pady=4)
    ttk.Button(pn, text="Enviar HEX libre", command=lambda: mdb_cmd(hex_n.get())).grid(row=7, column=1)

    # ---- venta completa
    pv = ttk.LabelFrame(root, text="4. VENTA COMPLETA (cobro Nayax + dispensado)")
    pv.pack(fill="x", padx=8, pady=4)
    s_lane = tk.StringVar(value="101")
    s_price = tk.StringVar(value="1.00")
    req_drop = tk.BooleanVar(value=True)
    ttk.Label(pv, text="Carril:").pack(side="left")
    ttk.Entry(pv, textvariable=s_lane, width=6).pack(side="left", padx=4)
    ttk.Label(pv, text="Precio EUR:").pack(side="left")
    ttk.Entry(pv, textvariable=s_price, width=6).pack(side="left", padx=4)
    ttk.Checkbutton(pv, text="Exigir sensor de caida", variable=req_drop).pack(side="left", padx=8)

    def sale():
        m, n = need("motor"), need("mdb")
        if not (m and n):
            return

        def job():
            try:
                r = run_sale(m, n, int(s_lane.get()), float(s_price.get().replace(",", ".")), log,
                             DELIVER_VARIANTS[variant.get()], int(tmo.get()), req_drop.get())
                log("VENTA", "RESULTADO: %s" % r)
            except Exception as e:
                log("VENTA", "Error: %s" % e)
        threading.Thread(target=job, daemon=True).start()

    ttk.Button(pv, text="VENDER", command=sale).pack(side="left", padx=10)

    # ---- log
    pl = ttk.LabelFrame(root, text="Registro (tambien se guarda en el fichero de log)")
    pl.pack(fill="both", expand=True, padx=8, pady=4)
    txt = tk.Text(pl, font=("Consolas", 9), wrap="none")
    txt.pack(fill="both", expand=True)

    def poll():
        try:
            while True:
                line = uiq.get_nowait()
                txt.insert("end", line + "\n")
                txt.see("end")
        except queue.Empty:
            pass
        root.after(100, poll)

    def note():
        w = tk.Toplevel(root)
        w.title("Anotar observacion")
        e = ttk.Entry(w, width=80)
        e.pack(padx=8, pady=8)
        e.focus()

        def ok(_=None):
            log("NOTA", e.get())
            w.destroy()
        e.bind("<Return>", ok)
        ttk.Button(w, text="Guardar", command=ok).pack(pady=4)

    ttk.Button(root, text="Anotar observacion en el log (ej: 'ha caido el producto del 101')",
               command=note).pack(pady=4)

    log("APP", "Programa iniciado. Log en %s" % log.path)
    refresh()
    poll()
    root.mainloop()
    for k in ("motor", "mdb"):
        if state[k]:
            state[k].close()


if __name__ == "__main__":
    main()
