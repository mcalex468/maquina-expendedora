# Mascota original de PRIMEPLUG ("Plugi"): maquinita morada con cara en la pantalla y la estrella del logo.
O = "#16112E"
def build(neon):
    def S(w=9, color=None, fill=None):
        c = color or ("#F7F2FF" if neon else O)
        fl = "none" if (neon or fill is None) else fill
        return f'fill="{fl}" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"'
    g = []; a = g.append
    def tube(d, w=30):
        if neon:
            a(f'<path d="{d}" {S(w*0.3)}/>')
        else:
            a(f'<path d="{d}" {S(w)}/>'); a(f'<path d="{d}" {S(w-14, "#FFFFFF")}/>')
    if not neon: a('<ellipse cx="430" cy="858" rx="240" ry="24" fill="#000" opacity="0.2"/>')
    tube("M340 700 C 335 760 320 800 300 830")
    tube("M500 700 C 510 760 530 795 555 822")
    a(f'<path d="M240 832 C 240 800 300 795 330 815 L 345 845 C 300 860 250 860 240 832 Z" {S(fill="#7C3AED")}/>')
    a(f'<path d="M246 842 L 343 846" {S(7, None if neon else "#FF5AAA")}/>')
    a(f'<path d="M530 815 C 560 795 625 800 625 832 C 615 858 565 860 520 845 Z" {S(fill="#7C3AED")}/>')
    a(f'<path d="M524 846 L 620 842" {S(7, None if neon else "#FF5AAA")}/>')
    tube("M250 470 C 190 430 170 360 185 300")
    a(f'<circle cx="188" cy="282" r="34" {S(fill="#FFFFFF")}/>')
    a(f'<path d="M168 260 L 158 238 M188 250 L 188 226 M208 260 L 218 240" {S(7)}/>')
    tube("M590 500 C 650 520 680 560 690 600")
    a(f'<path d="M650 615 L 735 615 L 745 720 L 640 720 Z" {S(fill="#FF5AAA")}/>')
    a(f'<path d="M672 615 C 672 585 712 585 712 615" {S(7)}/>')
    a(f'<path d="M692 648 C 695 664 700 669 716 672 C 700 675 695 680 692 696 C 689 680 684 675 668 672 C 684 669 689 664 692 648 Z" {S(5, fill="#FFFFFF")}/>')
    a(f'<circle cx="692" cy="612" r="28" {S(fill="#FFFFFF")}/>')
    a(f'<rect x="250" y="250" width="340" height="470" rx="56" {S(fill="#6D3BEF")}/>')
    if not neon:
        a('<path d="M548 252 Q 590 252 590 300 L 590 670 Q 590 718 548 718 Z" fill="#5523C9"/>')
        a(f'<rect x="250" y="250" width="340" height="470" rx="56" {S()}/>')
    a(f'<rect x="288" y="292" width="264" height="220" rx="30" {S(fill="#EDE9FE")}/>')
    if not neon: a('<path d="M302 330 L 340 302 L 372 302 L 302 356 Z" fill="#FFFFFF" opacity="0.85"/>')
    for cx in (370, 470):
        a(f'<ellipse cx="{cx}" cy="385" rx="30" ry="40" {S(fill="#FFFFFF")}/>')
        if neon: a(f'<ellipse cx="{cx+8}" cy="378" rx="12" ry="17" {S(6)}/>')
        else:
            a(f'<ellipse cx="{cx+8}" cy="378" rx="13" ry="18" fill="{O}"/>')
            a(f'<circle cx="{cx+13}" cy="370" r="5" fill="#FFFFFF"/>')
    a(f'<path d="M365 445 Q 420 498 478 445 Q 420 470 365 445 Z" {S(fill="#FF5AAA")}/>')
    if not neon: a('<circle cx="330" cy="442" r="14" fill="#FF9BCB" opacity="0.85"/><circle cx="512" cy="442" r="14" fill="#FF9BCB" opacity="0.85"/>')
    a(f'<rect x="300" y="545" width="150" height="26" rx="10" {S(6, fill="#FFD6EB")}/>')
    a(f'<rect x="300" y="600" width="240" height="70" rx="16" {S(6, fill="#16112E")}/>')
    a(f'<circle cx="490" cy="558" r="16" {S(6, fill="#FF5AAA")}/><circle cx="530" cy="558" r="10" {S(6, fill="#FFFFFF")}/>')
    star = "M420 110 C 428 156 440 168 486 176 C 440 184 428 196 420 242 C 412 196 400 184 354 176 C 400 168 412 156 420 110 Z"
    a(f'<path d="{star}" {S(fill="#FFFFFF")}/>')
    body = "\n".join(g)
    hdr = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="120 80 680 820" width="1360" height="1640">'
    if neon:
        return hdr + '''<defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8" result="b"/>
<feFlood flood-color="#FF4FD8"/><feComposite in2="b" operator="in" result="c"/><feMerge><feMergeNode in="c"/><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<g filter="url(#glow)">''' + body + '</g></svg>'
    return hdr + body + '</svg>'
open('mascot.svg','w').write(build(False)); open('mascot_neon.svg','w').write(build(True))
