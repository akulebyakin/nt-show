"""NT Show logo + app icons generator (fan of three slides, "NT Show" on the front one).
Usage: python3 gen.py <onest-800 font file> <out dir>"""
import sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
FONT, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)

def text_path(text, size, tracking, cx, cy):
    f = TTFont(FONT); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    s = size / upm; hm = f['hmtx']
    names = [cmap[ord(c)] for c in text]
    width = sum(hm[n][0] * s for n in names) + tracking * (len(names) - 1)
    capH = getattr(f['OS/2'], 'sCapHeight', 700) * s
    x = cx - width / 2; base = cy + capH / 2
    pen = SVGPathPen(gs)
    for n in names:
        gs[n].draw(TransformPen(pen, (s, 0, 0, -s, x, base)))
        x += hm[n][0] * s + tracking
    return pen.getCommands()

# --- the logo, in the 240x170 box of the phone app start screen
CARD = 'x="40" y="30" width="160" height="100" rx="14"'
def logo_defs(p):
    return f'''
<radialGradient id="{p}horizon" gradientUnits="userSpaceOnUse" cx="120" cy="180" r="100" gradientTransform="translate(120 180) scale(2.56 1) translate(-120 -180)">
  <stop offset=".60" stop-color="#05070f"/><stop offset=".612" stop-color="#5b9bff" stop-opacity=".55"/>
  <stop offset=".66" stop-color="#5b9bff" stop-opacity=".08"/><stop offset=".74" stop-color="#5b9bff" stop-opacity="0"/>
</radialGradient>
<filter id="{p}drop" x="-40%" y="-40%" width="180%" height="200%"><feDropShadow dx="0" dy="20" stdDeviation="20" flood-color="#000" flood-opacity=".5"/></filter>
<clipPath id="{p}front"><rect {CARD}/></clipPath>'''

def logo_body(p, text=True):
    t = f'<path d="{text_path("NT Show", 26, -0.6, 120, 80)}" fill="#fff"/>' if text else ''
    return f'''
<rect {CARD} fill="#f0a742" transform="translate(120 80) rotate(-10) translate(-26 8) translate(-120 -80)"/>
<rect {CARD} fill="#4fb3bf" transform="translate(120 80) rotate(10) translate(26 8) translate(-120 -80)"/>
<g filter="url(#{p}drop)"><rect {CARD} fill="#0a0f1f"/></g>
<g clip-path="url(#{p}front)"><rect {CARD} fill="url(#{p}horizon)"/></g>
<rect x="40.5" y="30.5" width="159" height="99" rx="13.5" fill="none" stroke="#fff" stroke-opacity=".12"/>
{t}'''

# fan bbox in 240x170 box is about x 6..234, y 2..150 (incl. rotation); visual centre ~ (120, 78)
def logo_svg(text=True):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 6 240 150" width="480" height="300" role="img" aria-label="NT Show">
<defs>{logo_defs("l")}</defs>{logo_body("l", text)}</svg>'''

MAC = "M285,100 H739 C843,100 924,181 924,285 V739 C924,843 843,924 739,924 H285 C181,924 100,843 100,739 V285 C100,181 181,100 285,100 Z"
FULL = "M0,0 H1024 V1024 H0 Z"

def icon_svg(shape, text=True):
    path = MAC if shape == "mac" else FULL
    # body box: mac 100..924, full 0..1024
    lo, hi = (100, 924) if shape == "mac" else (0, 1024)
    size = hi - lo; scale = size * 0.9 / 232
    cx = cy = 512
    drop = '<filter id="ish" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000" flood-opacity=".35"/></filter>' if shape == "mac" else ''
    stroke = f'<path d="{path}" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="3"/>' if shape == "mac" else ''
    k = size / 390  # blobs scaled from the 390px phone screen
    blobs = f'''<g filter="url(#blur)" opacity=".5">
<circle cx="{lo + 80*k:.0f}" cy="{lo + 120*k:.0f}" r="{160*k:.0f}" fill="#5b9bff"/>
<circle cx="{hi - 40*k:.0f}" cy="{lo + 230*k:.0f}" r="{150*k:.0f}" fill="#f0a742"/>
<circle cx="{lo + 150*k:.0f}" cy="{hi - 20*k:.0f}" r="{145*k:.0f}" fill="#4fb3bf"/></g>'''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs>{logo_defs("i")}{drop}
<filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{70*k:.0f}"/></filter>
<clipPath id="clip"><path d="{path}"/></clipPath></defs>
<path d="{path}" fill="#0c0c0d" {'filter="url(#ish)"' if shape=="mac" else ''}/>
<g clip-path="url(#clip)">{blobs}
<g transform="translate({cx} {cy}) scale({scale:.4f}) translate(-120 -78)">{logo_body("i", text)}</g></g>{stroke}</svg>'''

open(f"{OUT}/logo.svg", "w").write(logo_svg())
open(f"{OUT}/logo-mark.svg", "w").write(logo_svg(text=False))
open(f"{OUT}/icon-macos.svg", "w").write(icon_svg("mac"))
open(f"{OUT}/icon-fullbleed.svg", "w").write(icon_svg("full"))
print("ok")
