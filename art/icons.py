GLOW = '''<defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7" result="b"/>
<feFlood flood-color="{c}"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>'''
def Wf(w=9): return f'fill="none" stroke="#F7F2FF" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"'
W = Wf()
def Pf(w=9): return f'fill="none" stroke="#FFFFFF" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"'
P = Pf()
def svg(vb, body, c=None, w=1400):
    # trazo blanco liso, sin brillo: la app lo pinta del color del texto del tema
    x, y, ww, hh = vb
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {ww} {hh}" width="{w}" height="{int(w*hh/ww)}">{body}</svg>'

# 1) Dorso del DNI: tarjeta girandose (flecha curva) y la banda MRZ resaltada
mono = 'font-family="DejaVu Sans Mono, monospace" font-size="34" font-weight="bold" letter-spacing="3" fill="#F7F2FF" stroke="none"'
dni = f'''
<rect x="110" y="120" width="560" height="350" rx="34" {W}/>
<rect x="150" y="160" width="100" height="80" rx="14" {Wf(7)}/>
<path d="M150 200 L 185 200 M215 200 L 250 200 M185 160 L 185 240 M215 160 L 215 240 M185 185 L 215 185 M185 215 L 215 215" {Wf(5)}/>
<path d="M285 180 L 430 180 M285 220 L 400 220" {Wf(7)} opacity="0.75"/>
<rect x="480" y="150" width="140" height="130" rx="14" {Wf(7)}/>
<circle cx="550" cy="198" r="24" {Wf(6)}/>
<path d="M505 270 C 510 235 590 235 595 270" {Wf(6)}/>
<rect x="135" y="315" width="510" height="135" rx="16" {P}/>
<text x="155" y="352" {mono}>IDESP&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</text>
<text x="155" y="394" {mono}>&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</text>
<text x="155" y="436" {mono}>&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</text>
<path d="M745 140 C 830 170 840 300 760 360" {W}/>
<path d="M760 360 L 795 352 M760 360 L 772 326" {W}/>
<path d="M390 520 L 390 610" {P}/>
<path d="M355 575 L 390 612 L 425 575" {P}/>
<rect x="240" y="640" width="300" height="34" rx="17" {W}/>
'''
open('dni.svg','w').write(svg((60, 80, 840, 640), dni))

# 2) Pagar: movil/tarjeta acercandose al lector con ondas
pay = f'''
<rect x="120" y="150" width="230" height="400" rx="36" {W}/>
<path d="M200 185 L 270 185" {Wf(7)}/>
<circle cx="235" cy="505" r="14" {Wf(7)}/>
<rect x="165" y="260" width="150" height="100" rx="14" {P}/>
<path d="M185 300 L 240 300 M185 325 L 215 325" {Pf(7)}/>
<path d="M410 300 C 440 330 440 370 410 400" {P}/>
<path d="M450 270 C 500 320 500 380 450 430" {P}/>
<path d="M490 240 C 560 310 560 390 490 460" {P}/>
<rect x="600" y="210" width="220" height="300" rx="28" {W}/>
<rect x="635" y="250" width="150" height="90" rx="12" {Wf(7)}/>
<path d="M650 395 C 680 380 740 380 770 395" {Wf(7)}/>
<path d="M670 425 C 690 415 730 415 750 425" {Wf(7)}/>
<circle cx="710" cy="460" r="8" {Wf(7)}/>
'''
open('pagar.svg','w').write(svg((70, 110, 800, 460), pay))

# 3) Recoge tu producto: bandeja con flecha
tray = f'''
<path d="M300 120 L 300 300" {P}/>
<path d="M240 240 L 300 302 L 360 240" {P}/>
<rect x="110" y="360" width="380" height="170" rx="30" {W}/>
<path d="M150 420 L 450 420" {Wf(7)}/>
<path d="M240 470 L 320 470 L 335 510 L 225 510 Z" {Wf(7)}/>
<path d="M280 445 C 283 456 287 459 298 462 C 287 465 283 468 280 479 C 277 468 273 465 262 462 C 273 459 277 456 280 445 Z" {Pf(5)}/>
'''
open('recoge.svg','w').write(svg((70, 90, 460, 480), tray, w=900))
