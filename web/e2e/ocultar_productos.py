# Prueba de ocultar productos (interruptor, +18 de golpe, dias). Ejecutar despues de ofertas_y_cesta.py.
import json, urllib.request
from playwright.sync_api import sync_playwright
B="http://localhost:3100"; import tempfile; S=tempfile.mkdtemp(); errs=[]
with sync_playwright() as p:
    br=p.chromium.launch(); pg=br.new_page(viewport={"width":1440,"height":1000})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B+"/login"); pg.fill("#email","alex@test.com"); pg.fill("#password","secreto123"); pg.click("button"); pg.wait_for_url(B+"/")
    pg.goto(B+"/productos"); pg.click("button:has-text('Ocultar todos')"); pg.wait_for_url("**/productos?ok=1")
    pg.goto(B+"/maquinas/1"); tok=pg.inner_text("div.font-mono").strip()
    sync=lambda: json.load(urllib.request.urlopen(urllib.request.Request(B+"/api/device/sync",data=b"{}",headers={"Authorization":"Bearer "+tok,"Content-Type":"application/json"})))
    names=[l["product"]["name"] for l in sync()["lanes"]]; print("con +18 ocultos, la maquina recibe:", names)
    assert "Pack 2 Oxbar 1200" not in names
    pg.goto(B+"/productos"); pg.click("button:has-text('Mostrar todos')"); pg.wait_for_url("**/productos?ok=1")
    # ocultar palitos con el interruptor
    card=pg.locator("div.card", has_text="Pack Palitos")
    card.locator("button[title='Ocultar en la máquina']").click(); pg.wait_for_timeout(1200)
    names=[l["product"]["name"] for l in sync()["lanes"]]; print("con palitos oculto:", names)
    assert "Pack Palitos + Pulpos" not in names and "Pack 2 Oxbar 1200" in names
    # dias: ocultar 203 viernes
    pg.goto(B+"/productos/4"); pg.click("text=Vie"); pg.click("button:has-text('Guardar')"); pg.wait_for_url("**/productos?ok=1")
    l=[l for l in sync()["lanes"] if l["lane"]==203][0]; print("dias ocultos 203:", l["product"]["hiddenDays"]); assert l["product"]["hiddenDays"]==[5]
    pg.goto(B+"/productos"); pg.screenshot(path=f"{S}/e_productos.png", full_page=True)
    pg.goto(B+"/stock"); pg.screenshot(path=f"{S}/e_stock.png", full_page=True)
    br.close()
print("JS errors:", errs); print("OK")
