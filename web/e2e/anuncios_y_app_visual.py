# Prueba de Anuncios y App visual. Ejecutar despues de flujo_completo.py (usa su usuario).
import json, urllib.request
from playwright.sync_api import sync_playwright
B="http://localhost:3100"; import tempfile; S=tempfile.mkdtemp(); errs=[]
with sync_playwright() as p:
    br=p.chromium.launch(); pg=br.new_page(viewport={"width":1440,"height":1000})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B+"/login"); pg.fill("#email","alex@test.com"); pg.fill("#password","secreto123"); pg.click("button"); pg.wait_for_url(B+"/")
    # anuncios: añadir por URL
    pg.goto(B+"/anuncios"); pg.click("text=Añadir desde una dirección web")
    pg.fill("input[name=url]","https://example.com/promo-verano.jpg"); pg.fill("input[name=title]","Promo verano"); pg.click("button:has-text('Añadir')")
    pg.wait_for_selector("text=1 anuncio activo", timeout=8000)
    pg.screenshot(path=f"{S}/b_anuncios.png", full_page=True)
    # app visual: tema neon, cuadricula, instagram
    pg.goto(B+"/app-visual"); pg.click("text=Neón fiesta"); pg.click("text=Cuadrícula")
    pg.fill("input[placeholder='https://primeplug.es']","https://primeplug.es")
    pg.click("button:has-text('Guardar')"); pg.wait_for_selector("text=Guardado.", timeout=8000)
    pg.screenshot(path=f"{S}/b_visual.png", full_page=True)
    tok=None
    pg.goto(B+"/maquinas/1"); tok=pg.inner_text("div.font-mono").strip()
    pg.screenshot(path=f"{S}/b_maquina.png", full_page=True)
    br.close()
r=json.load(urllib.request.urlopen(urllib.request.Request(B+"/api/device/sync",data=b"{}",headers={"Authorization":"Bearer "+tok,"Content-Type":"application/json"})))
print("visual:", r["visual"]["theme"], r["visual"]["layout"], r["visual"]["website"], r["visual"]["instagram"])
print("tema dia:", r["themes"]["day"]["name"], "| noche:", r["themes"]["night"]["name"])
print("anuncios:", r["ads"])
assert r["visual"]["theme"]=="neon" and r["visual"]["layout"]=="cuadricula" and len(r["ads"])==1
print("JS errors:", errs); print("OK")
