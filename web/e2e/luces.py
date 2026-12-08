# Prueba de la seccion Luces de la maquina y su envio por /api/device/sync.
# Antes: UPDATE machines SET lights = '{}'  (empieza con los valores por defecto)
import json, urllib.request, tempfile
from playwright.sync_api import sync_playwright
B="http://localhost:3100"; S=tempfile.mkdtemp(); errs=[]
with sync_playwright() as p:
    br=p.chromium.launch(); pg=br.new_page(viewport={"width":1440,"height":1000})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B+"/login"); pg.fill("#email","alex@test.com"); pg.fill("#password","secreto123"); pg.click("button"); pg.wait_for_url(B+"/")
    pg.goto(B+"/maquinas/1"); tok=pg.inner_text("div.font-mono").strip()
    sync=lambda: json.load(urllib.request.urlopen(urllib.request.Request(B+"/api/device/sync",data=b"{}",headers={"Authorization":"Bearer "+tok,"Content-Type":"application/json"})))
    print("por defecto:", sync()["lights"])
    f=pg.locator("#luces")
    f.locator("label:has-text('Rojo')").click()
    f.locator("input[type=range]").fill("40")
    f.locator("label:has-text('Apagar automáticamente')").click()
    f.locator("input[name=offFrom]").fill("01:30"); f.locator("input[name=offTo]").fill("09:00")
    pg.screenshot(path=f"{S}/luces_form.png", full_page=True)
    f.locator("button:has-text('Guardar luces')").click(); pg.wait_for_url("**ok=luces**")
    L=sync()["lights"]; print("guardado:", L)
    assert L["mode"]=="rojo" and L["brightness"]==40 and L["schedule"] and L["offFrom"]=="01:30" and L["offTo"]=="09:00" and L["on"]
    # apagar con el interruptor conserva el resto
    pg.locator("#luces label:has-text('Luces encendidas')").click()
    with pg.expect_navigation(): pg.locator("#luces button:has-text('Guardar luces')").click()
    L=sync()["lights"]; print("apagadas:", L); assert not L["on"] and L["mode"]=="rojo" and L["schedule"] and L["brightness"]==40
    pg.locator("#luces").screenshot(path=f"{S}/luces_off.png")
    pg.locator("#luces label:has-text('Luces encendidas')").click()
    with pg.expect_navigation(): pg.locator("#luces button:has-text('Guardar luces')").click()
    assert sync()["lights"]["on"]
    pg.locator("#luces").screenshot(path=f"{S}/luces_on.png")
    br.close()
print("capturas:", S); print("JS errors:", errs); print("OK")
