"""
Analisis de ventas de PRIMEPLUG (funcion Python en Vercel: /api/analisis).

El panel (Next.js) le envia los datos ya leidos de la base de datos y esta funcion devuelve:
  - resumen, productos y packs mas vendidos, horas y dias fuertes
  - productos que se compran juntos -> ideas de packs
  - recomendaciones de precio (subir / bajar / revisar margen)
  - prevision de demanda y de reposicion por carril (dias hasta agotarse)
  - clasificacion ABC (Pareto), tendencia de cada producto y elasticidad al precio

Todo se calcula aqui mismo, gratis, sin servicios de pago:
  - reglas de asociacion (soporte, confianza y lift, como el algoritmo Apriori) para los packs
  - regresion lineal con estacionalidad semanal (numpy) para prever ventas
  - regresion log-log para estimar como reacciona la venta a un cambio de precio
Seguridad: solo responde si la cabecera x-internal-key coincide con el secreto del panel.
"""

from __future__ import annotations

from http.server import BaseHTTPRequestHandler
import hashlib
import hmac
import json
import math
import os
import random
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

try:
    import numpy as np
except Exception:  # sin numpy se usan calculos sencillos
    np = None

TEST_PRICE = 0.5  # ventas por debajo de este precio se consideran pruebas
DAYS_ES = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
DAYS_FULL = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]


def internal_key() -> str:
    secret = os.environ.get("AUTH_SECRET", "")
    return hashlib.sha256(f"{secret}:analisis".encode()).hexdigest() if secret else ""


def eur(x: float) -> str:
    return f"{x:,.2f} €".replace(",", "X").replace(".", ",").replace("X", ".")


def num(x: float) -> str:
    return str(x).replace(".", ",")


def parse_dt(s: str) -> datetime:
    s = s.replace("Z", "+00:00")
    try:
        return datetime.fromisoformat(s)
    except ValueError:
        return datetime.now(timezone.utc)


def nice_price(p: float, mode: str = "near") -> float:
    """Precios 'de tienda' (x,50 o x,90). mode: near (el mas cercano), up (>= p), down (<= p)."""
    if p <= 0:
        return 0.0
    if p < 6:  # precios pequenos: de 10 en 10 centimos
        f = {"up": math.ceil, "down": math.floor}.get(mode, round)
        return max(0.5, f(round(p * 10, 6)) / 10)
    base = math.floor(p)
    cands = sorted({round(c, 2) for n in (base - 1, base, base + 1) for c in (n + 0.5, n + 0.9) if c > 0})
    if mode == "up":
        return next((c for c in cands if c >= p - 1e-9), cands[-1])
    if mode == "down":
        return next((c for c in reversed(cands) if c <= p + 1e-9), cands[0])
    return min(cands, key=lambda c: abs(c - p))


# ---------------------------------------------------------------- datos de ejemplo
def demo_data(days: int) -> dict:
    """Ventas inventadas pero realistas para ver como queda la pagina antes de tener datos."""
    rnd = random.Random(42)
    products = [
        {"id": 1, "name": "Condones (2 uds.)", "price": 2.9, "cost": 0.6, "category": "Protección", "adult": False},
        {"id": 2, "name": "Condones sabor fresa", "price": 3.5, "cost": 0.8, "category": "Protección", "adult": False},
        {"id": 3, "name": "Palitos fluorescentes", "price": 2.9, "cost": 0.7, "category": "Fiesta y dulces", "adult": False},
        {"id": 4, "name": "Chuches", "price": 2.9, "cost": 0.9, "category": "Fiesta y dulces", "adult": False},
        {"id": 5, "name": "Halls", "price": 2.5, "cost": 0.8, "category": "Fiesta y dulces", "adult": False},
        {"id": 6, "name": "Chicles de sandía", "price": 2.5, "cost": 0.7, "category": "Fiesta y dulces", "adult": False},
        {"id": 7, "name": "Blueberry 600", "price": 11.0, "cost": 3.0, "category": "Vapers", "adult": True},
        {"id": 8, "name": "Energy Drink 1200", "price": 14.0, "cost": 4.0, "category": "Vapers", "adult": True},
        {"id": 9, "name": "Batería portátil", "price": 24.9, "cost": 9.0, "category": "Energía y seguridad", "adult": False},
        {"id": 10, "name": "Alcoholímetro", "price": 24.9, "cost": 8.0, "category": "Energía y seguridad", "adult": False},
    ]
    weights = [9, 4, 6, 7, 3, 2, 8, 5, 2, 1]
    offers = [
        {"id": 1, "name": "Pack Dulce", "price": 4.9, "items": [{"product_id": 4, "qty": 1}, {"product_id": 5, "qty": 1}]},
        {"id": 2, "name": "Pack Noche Segura", "price": 25.9, "items": [{"product_id": 10, "qty": 1}, {"product_id": 1, "qty": 1}]},
    ]
    sales = []
    now = datetime.now(timezone.utc)
    n_orders = days * 9
    for k in range(n_orders):
        d = now - timedelta(days=rnd.random() * days)
        hour = rnd.choices(range(24), weights=[3, 4, 4, 3, 2, 1, 0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 2, 3, 3, 4, 5, 6, 7, 5])[0]
        d = d.replace(hour=hour, minute=rnd.randint(0, 59))
        if d.weekday() >= 4:  # mas los fines de semana
            if rnd.random() < 0.3:
                continue
        ref = f"D{k}"
        if rnd.random() < 0.12:
            o = rnd.choice(offers)
            total = sum(next(p for p in products if p["id"] == it["product_id"])["price"] for it in o["items"])
            for it in o["items"]:
                p = next(p for p in products if p["id"] == it["product_id"])
                sales.append({"product_id": p["id"], "name": p["name"], "price": round(o["price"] * p["price"] / total, 2),
                              "cost": p["cost"], "offer_id": o["id"], "offer_name": o["name"], "ref": ref,
                              "at": d.isoformat(), "lane": None, "result": "OK"})
            continue
        n = rnd.choices([1, 2, 3], weights=[70, 22, 8])[0]
        picks = rnd.choices(products, weights=weights, k=n)
        if n >= 2 and rnd.random() < 0.5:  # pareja habitual: condones + palitos
            picks = [products[0], products[2]] + picks[2:]
        for p in picks:
            sales.append({"product_id": p["id"], "name": p["name"], "price": p["price"], "cost": p["cost"],
                          "offer_id": None, "offer_name": "", "ref": ref, "at": d.isoformat(), "lane": None, "result": "OK"})
    lanes = [
        {"machine": "PRIMEPLUG 1", "lane": 100 + i + 1, "product_id": p["id"], "name": p["name"],
         "stock": rnd.randint(1, 12), "capacity": 15}
        for i, p in enumerate(products)
    ]
    return {"days": days, "products": products, "offers": offers, "sales": sales, "lanes": lanes}



# ---------------------------------------------------------------- calculos (numpy)
def linfit(y: list[float]) -> tuple[float, float]:
    """Recta de regresion y = a + b*t (minimos cuadrados)."""
    n = len(y)
    if n < 2:
        return (y[0] if y else 0.0), 0.0
    if np is not None:
        b, a = np.polyfit(np.arange(n, dtype=float), np.asarray(y, dtype=float), 1)
        return float(a), float(b)
    tm = (n - 1) / 2
    ym = sum(y) / n
    num_ = sum((t - tm) * (v - ym) for t, v in enumerate(y))
    den = sum((t - tm) ** 2 for t in range(n)) or 1
    b = num_ / den
    return ym - b * tm, b


def forecast_series(daily: list[float], start_wd: int, horizon: int = 7) -> tuple[float, float]:
    """Prevision de los proximos `horizon` dias: tendencia lineal x estacionalidad semanal.
    Devuelve (unidades previstas, tendencia en % sobre la media del periodo)."""
    n = len(daily)
    mean = sum(daily) / n if n else 0.0
    if mean <= 0:
        return 0.0, 0.0
    # factor de cada dia de la semana (lunes=0) respecto a la media
    by_wd = defaultdict(list)
    for i, v in enumerate(daily):
        by_wd[(start_wd + i) % 7].append(v)
    factor = {wd: (sum(v) / len(v)) / mean if v else 1.0 for wd, v in by_wd.items()}
    # quitar la estacionalidad antes de ajustar la recta
    deseason = [v / (factor.get((start_wd + i) % 7, 1.0) or 1.0) for i, v in enumerate(daily)]
    a, b = linfit(deseason)
    total = 0.0
    for k in range(horizon):
        t = n + k
        total += max(0.0, a + b * t) * factor.get((start_wd + t) % 7, 1.0)
    trend = (b * n) / mean * 100  # cuanto ha cambiado en todo el periodo
    return total, max(-100.0, min(300.0, trend))


def association_rules(baskets: list[set], min_count: int = 2) -> list[dict]:
    """Reglas de asociacion entre parejas (como Apriori): soporte, confianza y lift."""
    n = len(baskets)
    if n == 0:
        return []
    single = Counter()
    pair = Counter()
    for b in baskets:
        items = sorted(b)
        single.update(items)
        for i in range(len(items)):
            for j in range(i + 1, len(items)):
                pair[(items[i], items[j])] += 1
    rules = []
    for (a, b), nab in pair.items():
        if nab < min_count:
            continue
        conf_ab = nab / single[a]
        conf_ba = nab / single[b]
        lift = (nab / n) / ((single[a] / n) * (single[b] / n))
        rules.append({"a": a, "b": b, "count": nab, "support": nab / n,
                      "confidence": max(conf_ab, conf_ba), "lift": lift,
                      "from": a if conf_ab >= conf_ba else b, "to": b if conf_ab >= conf_ba else a})
    # lo mas util: que se repita mucho y mas de lo esperado por azar
    rules.sort(key=lambda r: -(r["count"] * max(r["lift"], 0.5)))
    return rules


def elasticity(points: list[tuple[float, float]]) -> float | None:
    """Elasticidad precio: pendiente de log(ventas/dia) frente a log(precio). Necesita al menos 2 precios distintos."""
    pts = [(p, q) for p, q in points if p > 0 and q > 0]
    if len({round(p, 2) for p, _ in pts}) < 2:
        return None
    xs = [math.log(p) for p, _ in pts]
    ys = [math.log(q) for _, q in pts]
    if np is not None:
        slope = float(np.polyfit(np.asarray(xs), np.asarray(ys), 1)[0])
    else:
        xm, ym = sum(xs) / len(xs), sum(ys) / len(ys)
        den = sum((x - xm) ** 2 for x in xs) or 1
        slope = sum((x - xm) * (y - ym) for x, y in zip(xs, ys)) / den
    return slope


# ---------------------------------------------------------------- analisis
def analyze(data: dict) -> dict:
    days = max(1, int(data.get("days") or 30))
    products = {p["id"]: p for p in data.get("products", [])}
    offers = {o["id"]: o for o in data.get("offers", [])}
    all_sales = [s for s in data.get("sales", []) if s.get("result") == "OK"]
    tests = [s for s in all_sales if float(s.get("price") or 0) < TEST_PRICE and not s.get("offer_id")]
    tests += [s for s in all_sales if s.get("offer_id") and float(s.get("price") or 0) < 0.05]
    test_ids = {id(s) for s in tests}
    sales = [s for s in all_sales if id(s) not in test_ids]

    # --- resumen
    revenue = sum(float(s["price"]) for s in sales)
    cost = sum(float(s.get("cost") or 0) for s in sales)
    orders = len({s.get("ref") for s in sales})
    summary = {
        "revenue": round(revenue, 2),
        "profit": round(revenue - cost, 2),
        "units": len(sales),
        "orders": orders,
        "avg_ticket": round(revenue / orders, 2) if orders else 0,
        "per_day": round(revenue / days, 2),
        "tests_ignored": len(tests),
        "days": days,
    }

    # --- productos
    by_p = defaultdict(lambda: {"units": 0, "revenue": 0.0, "cost": 0.0, "name": ""})
    for s in sales:
        k = s.get("product_id") or s.get("name")
        r = by_p[k]
        r["units"] += 1
        r["revenue"] += float(s["price"])
        r["cost"] += float(s.get("cost") or 0)
        r["name"] = s.get("name") or r["name"]
    top_products = []
    for k, r in by_p.items():
        top_products.append({
            "product_id": k if isinstance(k, int) else None,
            "name": r["name"],
            "units": r["units"],
            "revenue": round(r["revenue"], 2),
            "profit": round(r["revenue"] - r["cost"], 2),
            "margin": round((r["revenue"] - r["cost"]) / r["revenue"] * 100) if r["revenue"] else 0,
            "share": round(r["revenue"] / revenue * 100) if revenue else 0,
            "per_week": round(r["units"] / days * 7, 1),
        })
    top_products.sort(key=lambda x: (-x["units"], -x["revenue"]))

    # --- clasificacion ABC (Pareto): A = el 80 % de lo facturado
    acc = 0.0
    for p in sorted(top_products, key=lambda x: -x["revenue"]):
        acc += p["revenue"]
        p["abc"] = "A" if revenue and acc / revenue <= 0.8 + 1e-9 else ("B" if revenue and acc / revenue <= 0.95 else "C")
    if top_products and revenue:
        first = max(top_products, key=lambda x: x["revenue"])
        first["abc"] = "A"

    # --- serie diaria por producto -> prevision de 7 dias y tendencia
    end = datetime.now(timezone.utc)
    start = end - timedelta(days=days)
    start_wd = start.astimezone(timezone(timedelta(hours=1))).weekday()
    series = defaultdict(lambda: [0.0] * days)
    price_pts = defaultdict(lambda: defaultdict(lambda: [0, set()]))  # producto -> precio -> [uds, dias]
    for s in sales:
        d = parse_dt(s["at"])
        i = min(days - 1, max(0, int((d - start).total_seconds() // 86400)))
        k = s.get("product_id") or s.get("name")
        series[k][i] += 1
        if not s.get("offer_id"):
            pp = price_pts[k][round(float(s["price"]), 2)]
            pp[0] += 1
            pp[1].add(i)
    forecast = []
    for p in top_products:
        k = p["product_id"] if p["product_id"] is not None else p["name"]
        nxt, trend = forecast_series(series[k], start_wd)
        p["next7"] = round(nxt, 1)
        p["trend_pct"] = round(trend)
        p["trend"] = "sube" if trend >= 15 else ("baja" if trend <= -15 else "estable")
        forecast.append({"name": p["name"], "next7": round(nxt, 1), "trend_pct": round(trend), "trend": p["trend"]})
    forecast.sort(key=lambda x: -x["next7"])

    # --- packs
    by_o = defaultdict(lambda: {"refs": set(), "revenue": 0.0, "name": ""})
    for s in sales:
        if s.get("offer_id"):
            r = by_o[s["offer_id"]]
            r["refs"].add(s.get("ref"))
            r["revenue"] += float(s["price"])
            r["name"] = s.get("offer_name") or r["name"]
    top_packs = sorted(
        [{"name": r["name"] or offers.get(k, {}).get("name", "Pack"), "sold": len(r["refs"]), "revenue": round(r["revenue"], 2)}
         for k, r in by_o.items()],
        key=lambda x: -x["sold"],
    )
    never_sold = [o["name"] for k, o in offers.items() if k not in by_o]

    # --- horas y dias
    hours = [0.0] * 24
    weekdays = [0.0] * 7
    for s in sales:
        d = parse_dt(s["at"]).astimezone(timezone(timedelta(hours=1)))  # hora de Madrid (aprox.)
        hours[d.hour] += float(s["price"])
        weekdays[d.weekday()] += float(s["price"])
    best_hour = max(range(24), key=lambda h: hours[h]) if revenue else None
    best_day = max(range(7), key=lambda d: weekdays[d]) if revenue else None

    # --- compras juntas: reglas de asociacion (sin contar los packs ya hechos)
    baskets = defaultdict(set)
    for s_ in sales:
        if not s_.get("offer_id") and s_.get("product_id"):
            baskets[s_.get("ref")].add(s_["product_id"])
    rules = association_rules(list(baskets.values()))
    existing = [frozenset(it["product_id"] for it in o.get("items", [])) for o in offers.values()]
    pack_ideas = []
    for r in rules:
        a_, b_ = r["a"], r["b"]
        if frozenset((a_, b_)) in existing or r["lift"] < 1.1:
            continue
        pa, pb = products.get(a_), products.get(b_)
        if not pa or not pb:
            continue
        regular = float(pa["price"]) + float(pb["price"])
        price = nice_price(regular * 0.88, "down")
        cost_ab = float(pa.get("cost") or 0) + float(pb.get("cost") or 0)
        if cost_ab and price - cost_ab < regular * 0.25:
            price = nice_price(regular * 0.94, "down")
        src, dst = products[r["from"]]["name"], products[r["to"]]["name"]
        pack_ideas.append({
            "products": [pa["name"], pb["name"]],
            "together": r["count"],
            "confidence": round(r["confidence"] * 100),
            "lift": round(r["lift"], 1),
            "regular": round(regular, 2),
            "price": round(price, 2),
            "text": f"Quien compra {src} se lleva también {dst} el {round(r['confidence'] * 100)} % de las veces "
                    f"({num(round(r['lift'], 1))} veces más de lo normal). Pack a {eur(price)} (sueltos {eur(regular)}).",
        })
        if len(pack_ideas) >= 4:
            break

    # --- recomendaciones de precio
    recs = []
    if top_products:
        units_sorted = sorted(p["units"] for p in top_products)
        hi = units_sorted[int(len(units_sorted) * 0.75)] if len(units_sorted) > 3 else units_sorted[-1]
    low_lanes = {l.get("product_id") for l in data.get("lanes", []) if l.get("capacity") and l["stock"] <= max(1, l["capacity"] * 0.2)}
    sold_ids = {p["product_id"] for p in top_products if p["product_id"]}
    for p in top_products:
        prod = products.get(p["product_id"]) if p["product_id"] else None
        if not prod:
            continue
        price = float(prod["price"])
        if price < TEST_PRICE:
            recs.append({"kind": "revisar", "name": prod["name"], "text": f"{prod['name']} está a {eur(price)}: parece un precio de prueba. Ponle su precio real."})
            continue
        if p["margin"] and p["margin"] < 35:
            recs.append({"kind": "revisar", "name": prod["name"], "text": f"{prod['name']} deja solo un {p['margin']} % de margen. Revisa el coste o súbelo a {eur(nice_price(price * 1.1, 'up'))}."})
        elif p["units"] >= hi and p["per_week"] >= 3:
            newp = nice_price(price * 1.06, "up")
            if newp > price:
                extra = " y se está quedando sin stock" if p["product_id"] in low_lanes else ""
                recs.append({"kind": "subir", "name": prod["name"], "text": f"{prod['name']} es de lo que más se vende ({num(p['per_week'])} por semana){extra}. Puedes probar a subirlo a {eur(newp)}."})
        elif p["per_week"] < 1 and days >= 14:
            best = top_products[0]["name"] if top_products and top_products[0]["name"] != prod["name"] else None
            tip = f" o mételo en un pack con {best}" if best else ""
            recs.append({"kind": "bajar", "name": prod["name"], "text": f"{prod['name']} se vende poco (menos de 1 por semana). Prueba a bajarlo a {eur(nice_price(price * 0.9, 'down'))}{tip}."})
    # elasticidad: solo si un producto se ha vendido a varios precios distintos
    for k, by_price in price_pts.items():
        prod = products.get(k) if isinstance(k, int) else None
        if not prod or len(by_price) < 2:
            continue
        pts = [(pr, v[0] / max(1, len(v[1]))) for pr, v in by_price.items() if v[0] >= 5 and pr >= TEST_PRICE]
        e = elasticity(pts)
        if e is None:
            continue
        price = float(prod["price"])
        if e > -0.6:
            recs.append({"kind": "subir", "name": prod["name"], "text": f"{prod['name']}: cuando cambiaste el precio las ventas casi no variaron (elasticidad {num(round(e, 1))}). Aguanta una subida a {eur(nice_price(price * 1.08, 'up'))}."})
        elif e < -1.5:
            recs.append({"kind": "bajar", "name": prod["name"], "text": f"{prod['name']}: las ventas reaccionan mucho al precio (elasticidad {num(round(e, 1))}). Bajarlo a {eur(nice_price(price * 0.92, 'down'))} puede hacerte ganar más en total."})

    for pid, prod in products.items():
        if pid not in sold_ids and float(prod.get("price") or 0) >= TEST_PRICE and days >= 14 and summary["units"] >= 20:
            recs.append({"kind": "bajar", "name": prod["name"], "text": f"{prod['name']} no se ha vendido en {days} días. Cámbialo de carril (más a la vista), bájalo de precio o quítalo."})
    for name in never_sold[:3]:
        if summary["units"] >= 20:
            recs.append({"kind": "pack", "name": name, "text": f"El {name} no se ha vendido nada en {days} días: revisa el precio o cámbialo por uno de los packs sugeridos."})

    # --- prevision de reposicion
    rate = defaultdict(float)
    for s in sales:
        if s.get("lane"):
            rate[(s.get("machine_id"), s["lane"])] += 1
        elif s.get("product_id"):
            rate[("p", s["product_id"])] += 1
    restock = []
    for l in data.get("lanes", []):
        per_day = rate.get((l.get("machine_id"), l["lane"])) or 0
        if not per_day and l.get("product_id"):
            # repartido entre los carriles del mismo producto
            same = [x for x in data.get("lanes", []) if x.get("product_id") == l["product_id"]] or [l]
            per_day = rate.get(("p", l["product_id"]), 0) / len(same)
        per_day = per_day / days
        # si hay prevision del producto, se usa (tiene en cuenta tendencia y dia de la semana)
        fp = next((p for p in top_products if p["product_id"] == l.get("product_id")), None)
        if fp and fp.get("next7"):
            same = [x for x in data.get("lanes", []) if x.get("product_id") == l.get("product_id")] or [l]
            per_day = fp["next7"] / 7 / len(same)
        left = int(l.get("stock") or 0)
        dleft = round(left / per_day, 1) if per_day > 0 else None
        restock.append({
            "machine": l.get("machine", ""),
            "lane": l["lane"],
            "name": l.get("name") or "",
            "stock": left,
            "capacity": int(l.get("capacity") or 0),
            "per_day": round(per_day, 2),
            "days_left": dleft,
        })
    restock.sort(key=lambda r: (r["days_left"] if r["days_left"] is not None else 9999, r["stock"]))

    # --- frases clave
    insights = []
    if summary["units"] == 0:
        insights.append("Todavía no hay ventas reales en este periodo. Cuando la máquina empiece a vender, aquí verás qué funciona mejor.")
    else:
        if top_products:
            t = top_products[0]
            insights.append(f"Lo más vendido es {t['name']}: {t['units']} unidades ({t['share']} % de lo facturado).")
        if best_hour is not None:
            insights.append(f"La hora más fuerte es de {best_hour}:00 a {best_hour + 1}:00 y el mejor día, el {DAYS_FULL[best_day]}.")
        if summary["avg_ticket"]:
            insights.append(f"Cada compra deja de media {eur(summary['avg_ticket'])}. Los packs y el descuento por cantidad ayudan a subirlo.")
        ups = [p["name"] for p in top_products if p.get("trend") == "sube" and p["units"] >= 5][:3]
        downs = [p["name"] for p in top_products if p.get("trend") == "baja" and p["units"] >= 5][:3]
        if ups:
            insights.append("Cada vez se vende más: " + ", ".join(ups) + ".")
        if downs:
            insights.append("Están bajando: " + ", ".join(downs) + ".")
        a_count = sum(1 for p in top_products if p.get("abc") == "A")
        if a_count:
            insights.append(f"{a_count} producto(s) hacen el 80 % de lo que facturas (clase A): que nunca falten.")
        soon = [r for r in restock if r["days_left"] is not None and r["days_left"] <= 3]
        if soon:
            insights.append(f"{len(soon)} carril(es) se quedarán vacíos en 3 días o menos: " + ", ".join(f"{r['name']} ({r['lane']})" for r in soon[:4]) + ".")
    if summary["units"] and cost == 0:
        insights.append("Los productos no tienen el coste puesto, así que el beneficio sale igual que lo facturado. Ponlo en cada producto para ver el beneficio real.")
    if summary["tests_ignored"]:
        insights.append(f"Se han ignorado {summary['tests_ignored']} ventas de prueba (precios de céntimos).")
    if summary["units"] and summary["units"] < 30:
        insights.append("Aún hay pocas ventas: las recomendaciones serán más fiables cuando haya más datos.")

    return {
        "summary": summary,
        "top_products": top_products[:12],
        "top_packs": top_packs[:8],
        "never_sold_packs": never_sold,
        "hours": [round(h, 2) for h in hours],
        "weekdays": [round(d, 2) for d in weekdays],
        "pack_ideas": pack_ideas,
        "forecast": forecast[:10],
        "engine": "numpy" if np is not None else "python",
        "recommendations": recs[:10],
        "restock": restock[:15],
        "insights": insights,
    }


# ---------------------------------------------------------------- HTTP (Vercel)
class handler(BaseHTTPRequestHandler):
    def _send(self, code: int, obj: dict):
        raw = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("cache-control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        self._send(200, {"ok": True, "service": "analisis", "python": True})

    def do_POST(self):
        expected = internal_key()
        got = self.headers.get("x-internal-key", "")
        if not expected or not hmac.compare_digest(expected, got):
            self._send(401, {"error": "no autorizado"})
            return
        try:
            n = int(self.headers.get("content-length") or 0)
            if n > 8_000_000:
                self._send(413, {"error": "demasiados datos"})
                return
            data = json.loads(self.rfile.read(n) or b"{}")
            demo = bool(data.get("demo"))
            if demo:
                data = demo_data(int(data.get("days") or 30))
            result = analyze(data)
            result["demo"] = demo
            self._send(200, result)
        except Exception as e:  # nunca devolver trazas
            self._send(500, {"error": f"error en el análisis: {type(e).__name__}"})
