# Plugi v2 - mascota original de PRIMEPLUG en estilo cartoon "rubber hose" (brazos de goma, guantes, zapatillas)
K = "#120E24"
def st(w=10, fill="none"): return f'fill="{fill}" stroke="{K}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"'
def glove(x, y, rot, s=1.0):
    # guante blanco de dibujos: palma, 3 dedos, pulgar y puno
    return f'''<g transform="translate({x} {y}) rotate({rot}) scale({s})">
<rect x="-34" y="40" width="68" height="34" rx="16" {st(9,"#FFFFFF")}/>
<ellipse cx="-30" cy="0" rx="16" ry="26" transform="rotate(-35 -30 0)" {st(9,"#FFFFFF")}/>
<rect x="-26" y="-58" width="20" height="62" rx="10" {st(9,"#FFFFFF")}/>
<rect x="-6" y="-66" width="20" height="70" rx="10" {st(9,"#FFFFFF")}/>
<rect x="14" y="-58" width="20" height="62" rx="10" {st(9,"#FFFFFF")}/>
<path d="M-38 -6 Q -40 46 0 48 Q 40 46 38 -6 Z" {st(9,"#FFFFFF")}/>
<path d="M-12 18 L -12 34 M2 16 L 2 34 M16 18 L 16 34" {st(6)}/>
</g>'''
def shoe(x, y, flip=1):
    return f'''<g transform="translate({x} {y}) scale({flip} 1)">
<path d="M-40 0 C -40 -40 10 -48 40 -24 C 70 -20 92 -6 92 14 L -40 14 Z" {st(10,"#FF4FA3")}/>
<path d="M-44 14 L 96 14 Q 98 34 80 34 L -32 34 Q -46 34 -44 14 Z" {st(10,"#FFFFFF")}/>
<path d="M8 -32 L 22 -16 M24 -36 L 36 -20 M40 -30 L 48 -16" {st(7)}/>
<path d="M-30 -10 Q -10 -4 0 -18" {st(7)}/>
</g>'''

g = []; a = g.append
a('<ellipse cx="470" cy="905" rx="330" ry="28" fill="#000" opacity="0.18"/>')
def hose(d, w=36):
    a(f'<path d="{d}" {st(w)}/>'); a(f'<path d="{d}" fill="none" stroke="#6A44F2" stroke-width="{w-18}" stroke-linecap="round"/>')
# brazo de apoyo (detras, a la derecha) y pierna de atras
hose("M720 640 C 790 680 815 770 820 840")
a(glove(822, 872, 185, 0.95))
hose("M440 850 C 340 880 220 890 120 882")
a(shoe(96, 886, -1))
# cuerpo inclinado hacia atras
a('<g transform="rotate(12 450 860) translate(0 110)">')

a(f'<path d="M640 260 L 690 240 L 690 700 L 640 740 Z" {st(10,"#3B1FA8")}/>')
a(f'<path d="M260 260 L 310 220 L 690 240 L 640 260 Z" {st(10,"#8F6BFF")}/>')
a('<defs><linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7B4DFF"/><stop offset="1" stop-color="#4A2BD6"/></linearGradient>'
  '<linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E6F4FF"/><stop offset="1" stop-color="#B9D8FF"/></linearGradient></defs>')
a(f'<rect x="250" y="250" width="400" height="500" rx="46" {st(10,"url(#bd)")}/>')
a('<path d="M280 290 Q 285 270 310 268 L 360 268" fill="none" stroke="#B9A2FF" stroke-width="10" stroke-linecap="round"/>')
# pantalla con la cara
a(f'<rect x="290" y="290" width="320" height="170" rx="28" {st(9,"#F3EEFF")}/>')
a(f'<ellipse cx="395" cy="355" rx="22" ry="34" {st(0,K)}/>')
a('<path d="M399 330 L 411 336 L 403 352 Z" fill="#FFFFFF"/>')
a(f'<path d="M482 362 Q 505 338 528 362" {st(10)}/>')  # guino
a(f'<path d="M345 330 Q 360 312 380 318" {st(7)}/><path d="M520 318 Q 540 312 555 330" {st(7)}/>')
a(f'<path d="M405 400 Q 450 452 498 400 Z" {st(8,"#2A0F2E")}/>')
a('<path d="M425 425 Q 452 410 478 425 Q 465 443 450 444 Q 435 443 425 425 Z" fill="#FF6FA8"/>')
a('<ellipse cx="335" cy="408" rx="20" ry="12" fill="#FF8FC4" opacity="0.9"/><ellipse cx="565" cy="408" rx="20" ry="12" fill="#FF8FC4" opacity="0.9"/>')
# escaparate con productos
a(f'<rect x="290" y="485" width="230" height="170" rx="18" {st(9,"url(#gl)")}/>')
cols = ["#FF4FA3","#FFC83D","#2DD4BF","#FF7A45","#7C3AED","#3B82F6"]
i = 0
for r in range(2):
    for c in range(3):
        x = 308 + c*70; y = 500 + r*80
        a(f'<rect x="{x}" y="{y}" width="50" height="58" rx="8" {st(6,cols[i])}/>')
        a(f'<path d="M{x+10} {y+18} L {x+40} {y+18}" stroke="#fff" stroke-width="6" stroke-linecap="round"/>')
        i += 1
a(f'<path d="M300 572 L 510 572" {st(6)}/>')
a('<path d="M305 500 L 330 495 L 300 560 Z" fill="#fff" opacity="0.6"/>')
# teclado y ranura
a(f'<rect x="540" y="485" width="80" height="170" rx="16" {st(8,"#2A1A6E")}/>')
for r in range(3):
    for c in range(2):
        a(f'<circle cx="{562+c*36}" cy="{512+r*34}" r="10" {st(5,"#FF4FA3" if (r+c)%2==0 else "#FFFFFF")}/>')
a(f'<rect x="556" y="616" width="48" height="12" rx="6" {st(5,"#FFC83D")}/>')
a(f'<rect x="300" y="676" width="310" height="50" rx="14" {st(8,K)}/>')
# estrella del logo, como antena, con brillitos
a(f'<path d="M450 110 C 458 160 470 172 520 180 C 470 188 458 200 450 250 C 442 200 430 188 380 180 C 430 172 442 160 450 110 Z" transform="translate(0 -12)" {st(9,"#FFFFFF")}/>')
a(f'<path d="M560 140 l 6 14 l 14 6 l -14 6 l -6 14 l -6 -14 l -14 -6 l 14 -6 z" {st(5,"#FFC83D")}/>')
a(f'<path d="M330 150 l 4 10 l 10 4 l -10 4 l -4 10 l -4 -10 l -10 -4 l 10 -4 z" {st(5,"#FF4FA3")}/>')

a('</g>')
# pierna delantera con la rodilla arriba
hose("M380 820 C 330 700 250 690 250 780 C 250 820 252 845 254 860")
a(shoe(250, 880, -1))
# brazo que brinda con la lata
hose("M350 520 C 250 510 195 440 200 360")
a('<g transform="rotate(-12 190 250)">')
a(f'<rect x="150" y="170" width="80" height="130" rx="14" {st(10,"#FF4FA3")}/>')
a(f'<rect x="156" y="164" width="68" height="18" rx="8" {st(8,"#E5E7EB")}/>')
a(f'<path d="M170 220 L 210 220 M170 245 L 200 245" stroke="#fff" stroke-width="8" stroke-linecap="round"/>')
a(f'<path d="M190 205 l 6 12 l 12 6 l -12 6 l -6 12 l -6 -12 l -12 -6 l 12 -6 z" {st(4,"#FFFFFF")}/>')
a('</g>')
a(glove(200, 300, 90, 0.95))
a(f'<path d="M110 160 l -24 -16 M120 130 l -10 -26 M150 120 l 4 -26" {st(8)}/>')
svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 60 920 900" width="1840" height="1800">' + "\n".join(g) + '</svg>'
open('mascot_relax.svg','w').write(svg)
