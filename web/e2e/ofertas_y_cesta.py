# Prueba de Ofertas, cesta y devoluciones pendientes. Ejecutar despues de flujo_completo.py.
import json, urllib.request
from playwright.sync_api import sync_playwright
B="http://localhost:3100"; import tempfile; S=tempfile.mkdtemp(); errs=[]
with sync_playwright() as p:
    br=p.chromium.launch(); pg=br.new_page(viewport={"width":1440,"height":1000})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B+"/login"); pg.fill("#email","alex@test.com"); pg.fill("#password","secreto123"); pg.click("button"); pg.wait_for_url(B+"/")
    # carril 101 con palitos (5 uds) para la oferta
    pg.goto(B+"/stock"); pg.click("text=101"); pg.select_option("select", label="Pack Palitos + Pulpos · 5,00 €"); pg.click("button:has-text('Lleno')"); pg.click("button:has-text('Guardar')"); pg.wait_for_selector("text=Pack Palitos", timeout=8000)
    # oferta: 1 x 2 Oxbar + 1 x Palitos por 26
    pg.goto(B+"/ofertas/nueva")
    pg.fill("input[name=name]","Pack fiesta"); pg.fill("input[name=description]","Oxbar + Palitos")
    pg.select_option("select >> nth=0", label="Pack 2 Oxbar 1200 · 24,00 €")
    pg.click("text=+ Añadir otro producto"); pg.select_option("select >> nth=1", label="Pack Palitos + Pulpos · 5,00 €")
    pg.fill("input[name=price]","26"); pg.wait_for_selector("text=ahorra 3,00 €")
    pg.check("input[name=auto_apply]"); pg.click("button:has-text('Guardar oferta')"); pg.wait_for_url("**/ofertas?ok=*")
    pg.screenshot(path=f"{S}/c_ofertas.png", full_page=True)
    assert "Pack fiesta" in pg.content() and "Quedan" in pg.content()
    pg.goto(B+"/maquinas/1"); tok=pg.inner_text("div.font-mono").strip()
    def sync(body):
        return json.load(urllib.request.urlopen(urllib.request.Request(B+"/api/device/sync",data=json.dumps(body).encode(),headers={"Authorization":"Bearer "+tok,"Content-Type":"application/json"})))
    r=sync({})
    off=r["offers"][0]; print("oferta enviada a la maquina:", off["name"], off["price"], off["items"])
    # venta de la oferta: Oxbar cae, Palitos no cae -> devolver
    r=sync({"status":{"motor":True,"nayax":True},"sales":[
      {"id":"o1-a","lane":203,"price":21.52,"result":"OK","orderRef":"o1","offerId":off["id"]},
      {"id":"o1-b","lane":101,"price":4.48,"result":"REFUND_PENDING","orderRef":"o1","offerId":off["id"],"laneEmpty":True}]})
    st={l["lane"]:l["stock"] for l in r["lanes"]}; print("stock tras la venta:", st)
    assert st[101]==0
    pg.goto(B+"/"); assert "que no cayeron" in pg.content(); pg.screenshot(path=f"{S}/c_inicio_devolver.png")
    pg.goto(B+"/pedidos?resultado=REFUND_PENDING"); assert "Oferta: Pack fiesta" in pg.content()
    pg.screenshot(path=f"{S}/c_pedidos.png", full_page=True)
    pg.click("text=Ya lo he devuelto en Nayax"); pg.wait_for_timeout(1500)
    pg.goto(B+"/pedidos"); assert "Devuelto" in pg.content()
    # vista previa de cada presentacion
    for lay in ["Carrusel","Cuadrícula","Escaparate","Filas por categoría"]:
        pg.goto(B+"/app-visual"); pg.click(f"button:has-text('{lay}')"); pg.wait_for_timeout(1200)
        pg.locator("div.mx-auto.w-\\[300px\\]").screenshot(path=f"{S}/d_{lay[:5]}.png")
    pg.goto(B+"/app-visual"); pg.screenshot(path=f"{S}/c_visual.png", full_page=True)
    br.close()
print("JS errors:", errs); print("OK")
