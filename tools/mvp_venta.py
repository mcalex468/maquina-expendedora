# -*- coding: utf-8 -*-
"""
MVP de venta PRIMEPLUG - el portatil hace de cerebro de la maquina.

  - Pantalla de productos (catalogo en productos.json, editable)
  - El cliente elige -> paga en el Nayax -> cae el producto
  - Descuenta stock y guarda cada venta en ventas.csv

Necesita maquina_test.py en la misma carpeta (usa su protocolo).
Ejecutar:  python mvp_venta.py
Ajustes (puertos COM, formato de orden): boton "Ajustes" abajo a la derecha.
"""

import csv
import json
import os
import threading
import time
from datetime import datetime

import maquina_test as mt

HERE = os.path.dirname(os.path.abspath(__file__))
F_PRODUCTS = os.path.join(HERE, "productos.json")
F_CONFIG = os.path.join(HERE, "config.json")
F_SALES = os.path.join(HERE, "ventas.csv")

DEFAULT_PRODUCTS = [
    # carril = numero que se ve en la maquina (101, 102...). REVISAR.
    {"codigo": "206", "nombre": "Pack Palitos + Pulpos", "precio": 5.00, "carril": 101, "stock": 9, "mayor_edad": False},
    {"codigo": "205", "nombre": "Pack Alcoholimetro + Pulpos", "precio": 20.00, "carril": 102, "stock": 9, "mayor_edad": False},
    {"codigo": "204", "nombre": "Pack 3 Oxbar 1200", "precio": 35.00, "carril": 103, "stock": 9, "mayor_edad": True},
    {"codigo": "203", "nombre": "Pack 2 Oxbar 1200", "precio": 24.00, "carril": 104, "stock": 9, "mayor_edad": True},
    {"codigo": "000", "nombre": "Producto de prueba", "precio": 1.00, "carril": 105, "stock": 9, "mayor_edad": False},
]

DEFAULT_CONFIG = {
    "puerto_motores": "",
    "puerto_nayax": "",
    "formato_orden": "a",
    "timeout_motor": 10,
    "exigir_sensor_caida": True,
    "titulo": "PRIMEPLUG",
}


def load_json(path, default):
    if not os.path.exists(path):
        save_json(path, default)
        return json.loads(json.dumps(default))
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)


def record_sale(product, result):
    new = not os.path.exists(F_SALES)
    with open(F_SALES, "a", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, delimiter=";")
        if new:
            w.writerow(["fecha", "codigo", "producto", "carril", "precio", "resultado"])
        w.writerow([datetime.now().strftime("%Y-%m-%d %H:%M:%S"), product["codigo"],
                    product["nombre"], product["carril"], "%.2f" % product["precio"], result])


RESULT_TEXT = {
    "ok": ("Recoge tu producto", "Gracias por tu compra"),
    "denegado": ("Pago no aprobado", "No se ha realizado ningun cargo"),
    "timeout_pago": ("Tiempo agotado", "No se ha realizado ningun cargo"),
    "fallo_dispensado": ("No se pudo entregar", "El cobro se ha anulado"),
}


def main():
    import tkinter as tk
    from tkinter import ttk, messagebox
    import serial
    from serial.tools import list_ports

    products = load_json(F_PRODUCTS, DEFAULT_PRODUCTS)
    cfg = load_json(F_CONFIG, DEFAULT_CONFIG)
    log = mt.Logger(HERE)
    links = {"motor": None, "mdb": None}
    busy = {"v": False}

    BG, FG, ACC, CARD = "#14102a", "#ffffff", "#7b3fe4", "#231c45"

    root = tk.Tk()
    root.title("PRIMEPLUG - MVP venta")
    root.geometry("1024x700")
    root.configure(bg=BG)

    def open_port(name):
        return serial.Serial(name, 9600, bytesize=8, parity="N", stopbits=1, timeout=0.05)

    status = tk.StringVar(value="Desconectado")

    def connect():
        for k in ("motor", "mdb"):
            if links[k]:
                links[k].close()
                links[k] = None
        msgs = []
        try:
            if cfg["puerto_motores"]:
                links["motor"] = mt.MotorLink(open_port(cfg["puerto_motores"]), log,
                                                reopen=lambda: open_port(cfg["puerto_motores"]))
                msgs.append("Motores OK")
        except Exception as e:
            msgs.append("Motores ERROR: %s" % e)
        try:
            if cfg["puerto_nayax"]:
                links["mdb"] = mt.MdbLink(open_port(cfg["puerto_nayax"]), log)
                msgs.append("Nayax OK")
        except Exception as e:
            msgs.append("Nayax ERROR: %s" % e)
        status.set(" | ".join(msgs) or "Configura los puertos en Ajustes")
        log("MVP", status.get())
        if links["mdb"]:
            def init():
                for k in ("config", "minmax", "request_id", "always_idle", "enable"):
                    links["mdb"].send_hex(mt.MDB_CMDS[k])
                    time.sleep(1.5)
                log("MVP", "Lector Nayax iniciado")
            threading.Thread(target=init, daemon=True).start()

    # ---------------- pantallas
    container = tk.Frame(root, bg=BG)
    container.pack(fill="both", expand=True)

    def clear():
        for w in container.winfo_children():
            w.destroy()

    def show_catalog():
        clear()
        tk.Label(container, text=cfg.get("titulo", "PRIMEPLUG"), font=("Segoe UI", 34, "bold"),
                 bg=BG, fg=FG).pack(pady=(20, 0))
        tk.Label(container, text="Toca un producto para comprar  ·  Pago con tarjeta y movil",
                 font=("Segoe UI", 13), bg=BG, fg="#bbb").pack(pady=(0, 15))
        grid = tk.Frame(container, bg=BG)
        grid.pack(expand=True)
        for i, p in enumerate(products):
            agotado = p["stock"] <= 0
            card = tk.Frame(grid, bg=CARD, width=280, height=170, cursor="hand2")
            card.grid(row=i // 3, column=i % 3, padx=12, pady=12)
            card.pack_propagate(False)
            tk.Label(card, text=p["nombre"], font=("Segoe UI", 15, "bold"), bg=CARD, fg=FG,
                     wraplength=250).pack(pady=(18, 4))
            tk.Label(card, text="%.2f €" % p["precio"], font=("Segoe UI", 22, "bold"),
                     bg=CARD, fg="#b98cff").pack()
            info = "AGOTADO" if agotado else "Carril %s · %d uds%s" % (
                p["carril"], p["stock"], "  · +18" if p.get("mayor_edad") else "")
            tk.Label(card, text=info, font=("Segoe UI", 10), bg=CARD,
                     fg="#ff6b6b" if agotado else "#999").pack(pady=6)
            if not agotado:
                for w in [card] + list(card.winfo_children()):
                    w.bind("<Button-1>", lambda e, prod=p: start_purchase(prod))
        bottom = tk.Frame(container, bg=BG)
        bottom.pack(fill="x", side="bottom", pady=8)
        tk.Label(bottom, textvariable=status, bg=BG, fg="#777", font=("Segoe UI", 9)).pack(side="left", padx=10)
        tk.Button(bottom, text="Ajustes", command=show_settings).pack(side="right", padx=10)

    def message_screen(title, sub, color=FG, button=None):
        clear()
        tk.Label(container, text=title, font=("Segoe UI", 34, "bold"), bg=BG, fg=color).pack(pady=(160, 10))
        tk.Label(container, text=sub, font=("Segoe UI", 16), bg=BG, fg="#ccc").pack()
        if button:
            tk.Button(container, text=button[0], font=("Segoe UI", 14), command=button[1]).pack(pady=30)

    def start_purchase(p):
        if busy["v"]:
            return
        if not (links["motor"] and links["mdb"]):
            messagebox.showwarning("Aviso", "Conecta motores y Nayax en Ajustes")
            return
        if p.get("mayor_edad"):
            if not messagebox.askyesno("+18", "Producto solo para mayores de 18 años.\n¿Confirmas que eres mayor de edad?"):
                return
        busy["v"] = True
        message_screen("%.2f €" % p["precio"], "Acerca tu tarjeta o movil al lector\n\n%s" % p["nombre"], "#b98cff")

        def job():
            try:
                r = mt.run_sale(links["motor"], links["mdb"], int(p["carril"]), float(p["precio"]), log,
                                cfg.get("formato_orden", "a"), int(cfg.get("timeout_motor", 10)),
                                bool(cfg.get("exigir_sensor_caida", True)))
            except Exception as e:
                log("MVP", "Error en venta: %s" % e)
                r = "fallo_dispensado"
            root.after(0, lambda: finish(p, r))
        threading.Thread(target=job, daemon=True).start()

    def finish(p, r):
        record_sale(p, r)
        if r == "ok":
            p["stock"] = max(0, p["stock"] - 1)
            save_json(F_PRODUCTS, products)
        t, s = RESULT_TEXT.get(r, ("Error", r))
        message_screen(t, s, "#5fe08a" if r == "ok" else "#ff6b6b")
        busy["v"] = False
        root.after(5000, show_catalog)

    def show_settings():
        w = tk.Toplevel(root)
        w.title("Ajustes")
        ports = [p.device for p in list_ports.comports()]
        vm = tk.StringVar(value=cfg["puerto_motores"])
        vn = tk.StringVar(value=cfg["puerto_nayax"])
        vf = tk.StringVar(value=cfg.get("formato_orden", "a"))
        vs = tk.BooleanVar(value=cfg.get("exigir_sensor_caida", True))
        rows = [("Puerto motores", ttk.Combobox(w, textvariable=vm, values=ports)),
                ("Puerto Nayax", ttk.Combobox(w, textvariable=vn, values=ports)),
                ("Formato orden (a/b/c)", ttk.Combobox(w, textvariable=vf, values=["a", "b", "c"]))]
        for i, (lbl, wid) in enumerate(rows):
            ttk.Label(w, text=lbl).grid(row=i, column=0, sticky="w", padx=8, pady=4)
            wid.grid(row=i, column=1, padx=8, pady=4)
        ttk.Checkbutton(w, text="Exigir sensor de caida", variable=vs).grid(row=3, column=0, columnspan=2, sticky="w", padx=8)
        ttk.Label(w, text="Puertos detectados: %s" % (", ".join(ports) or "ninguno")).grid(row=4, column=0, columnspan=2, padx=8)
        ttk.Label(w, text="Productos, precios, carriles y stock: editar productos.json").grid(row=5, column=0, columnspan=2, padx=8, pady=4)

        def save():
            cfg.update(puerto_motores=vm.get(), puerto_nayax=vn.get(), formato_orden=vf.get(),
                       exigir_sensor_caida=vs.get())
            save_json(F_CONFIG, cfg)
            w.destroy()
            connect()
            show_catalog()

        def reload_products():
            products[:] = load_json(F_PRODUCTS, DEFAULT_PRODUCTS)
            show_catalog()

        ttk.Button(w, text="Guardar y conectar", command=save).grid(row=6, column=0, pady=8)
        ttk.Button(w, text="Recargar productos.json", command=reload_products).grid(row=6, column=1, pady=8)

    show_catalog()
    if cfg["puerto_motores"] or cfg["puerto_nayax"]:
        connect()
    root.mainloop()
    for k in ("motor", "mdb"):
        if links[k]:
            links[k].close()


if __name__ == "__main__":
    main()
