# Prueba de extremo a extremo del panel. Necesita la web en http://localhost:3100 con una base de datos VACIA.
# Uso: python3 web/e2e/flujo_completo.py
import json, sys, urllib.request
from playwright.sync_api import sync_playwright

B = "http://localhost:3100"
import os, tempfile
S = tempfile.mkdtemp()
errors = []

with sync_playwright() as p:
    br = p.chromium.launch()
    pg = br.new_page(viewport={"width": 1280, "height": 900})
    pg.on("pageerror", lambda e: errors.append(str(e)))

    # 1. Primer arranque
    pg.goto(B + "/")
    assert "/setup" in pg.url, pg.url
    pg.fill("#name", "Alex Prueba")
    pg.fill("#email", "alex@test.com")
    pg.fill("#password", "secreto123")
    pg.click("button")
    pg.wait_for_url(B + "/")
    pg.screenshot(path=f"{S}/1_inicio.png", full_page=True)
    assert "Hola, Alex" in pg.content()

    # 2. Stock: asignar producto a 203 con 5 uds
    pg.goto(B + "/stock")
    pg.click("text=203")
    pg.select_option("select", label="Pack 2 Oxbar 1200 · 24,00 €")
    pg.click("button:has-text(\"Vacío\")")
    for _ in range(5): pg.click("button:has-text(\"+\") >> nth=-1")

    pg.click("button:has-text('Guardar')")
    pg.wait_for_selector("text=5/9", timeout=8000)
    pg.screenshot(path=f"{S}/2_stock.png", full_page=True)

    # 3. Productos
    pg.goto(B + "/productos")
    pg.screenshot(path=f"{S}/3_productos.png", full_page=True)
    assert "carriles 203" in pg.content()

    # 4. Token de la maquina
    pg.goto(B + "/maquinas/1")
    token = pg.inner_text("div.font-mono").strip()
    pg.screenshot(path=f"{S}/4_maquina.png", full_page=True)

    # 5. API de la maquina: venta OK + venta que no cae + reenvio duplicado
    def sync(body):
        req = urllib.request.Request(B + "/api/device/sync", data=json.dumps(body).encode(),
                                     headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
        return json.load(urllib.request.urlopen(req))
    r1 = sync({"appVersion": "0.2.0", "status": {"motor": True, "nayax": True},
               "sales": [{"id": "v1", "lane": 203, "price": 24, "result": "OK"}]})
    lane = [l for l in r1["lanes"] if l["lane"] == 203][0]
    assert lane["stock"] == 4, lane
    r2 = sync({"status": {"motor": True, "nayax": True},
               "sales": [{"id": "v1", "lane": 203, "price": 24, "result": "OK"},
                         {"id": "v2", "lane": 203, "price": 24, "result": "DISPENSE_FAILED", "laneEmpty": True}]})
    lane = [l for l in r2["lanes"] if l["lane"] == 203][0]
    assert lane["stock"] == 0, lane
    assert r2["ackSales"] == ["v1", "v2"], r2["ackSales"]
    print("API ok:", lane, "productos:", lane["product"]["name"])
    try:
        urllib.request.urlopen(urllib.request.Request(B + "/api/device/sync", data=b"{}", headers={"Authorization": "Bearer malo"}))
        print("ERROR: token malo aceptado"); sys.exit(1)
    except urllib.error.HTTPError as e:
        assert e.code == 401

    # 6. Pedidos (1 cobrada, 1 fallida; el duplicado no cuenta)
    pg.goto(B + "/pedidos")
    pg.screenshot(path=f"{S}/5_pedidos.png", full_page=True)
    c = pg.content()
    assert "No cayó · anulada" in c and "Cobrada" in c
    resp = pg.request.get(B + "/api/pedidos/csv")
    assert resp.status == 200 and "Pack 2 Oxbar" in resp.text(), resp.status

    # 7. Inicio con datos + llenar maquina
    pg.goto(B + "/stock")
    pg.once("dialog", lambda d: d.accept())
    pg.click("text=Llenar toda la máquina")
    pg.wait_for_selector("text=9/9", timeout=8000)
    pg.goto(B + "/")
    pg.screenshot(path=f"{S}/6_inicio_datos.png", full_page=True)

    # 8. Usuario reponedor solo con Stock
    pg.goto(B + "/usuarios")
    f = pg.locator("form").last
    f.locator("input[name=name]").fill("Repo")
    f.locator("input[name=email]").fill("repo@test.com")
    f.locator("input[name=password]").fill("repo12345")
    for k in ["inicio", "pedidos"]:
        f.locator(f"input[name=perm_{k}]").uncheck()
    f.locator("button").click()
    pg.wait_for_url("**/usuarios?ok=1")
    ctx2 = br.new_context(viewport={"width": 390, "height": 844})
    m = ctx2.new_page()
    m.goto(B + "/login")
    m.fill("#email", "repo@test.com"); m.fill("#password", "repo12345"); m.click("button")
    m.wait_for_load_state("networkidle")
    m.goto(B + "/pedidos"); m.wait_for_load_state("networkidle")
    assert "/stock" in m.url, "reponedor no deberia ver pedidos: " + m.url
    m.screenshot(path=f"{S}/7_movil_reponedor.png", full_page=True)
    br.close()

print("ERRORES JS:", errors)
print("TODO OK")
