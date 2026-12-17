import math, os, sys
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)

def squircle(cx, cy, r, n=5.0, steps=256):
    pts=[]
    for i in range(steps):
        t=2*math.pi*i/steps
        c,s=math.cos(t),math.sin(t)
        x=cx+r*math.copysign(abs(c)**(2/n),c); y=cy+r*math.copysign(abs(s)**(2/n),s)
        pts.append(f"{x:.2f},{y:.2f}")
    return "M"+" L".join(pts)+" Z"

MAC = "M285,100 H739 C843,100 924,181 924,285 V739 C924,843 843,924 739,924 H285 C181,924 100,843 100,739 V285 C100,181 181,100 285,100 Z"   # macOS grid: 824 body on 1024 canvas
FULL = "M0,0 H1024 V1024 H0 Z"

DEFS = """
<linearGradient id="bgDark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2c34"/><stop offset="1" stop-color="#121214"/></linearGradient>
<linearGradient id="bgBlue" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6aa5ff"/><stop offset="1" stop-color="#2557d6"/></linearGradient>
<linearGradient id="slide" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6aa5ff"/><stop offset="1" stop-color="#2f66e6"/></linearGradient>
<linearGradient id="slideP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a07bf5"/><stop offset="1" stop-color="#6a45c9"/></linearGradient>
<linearGradient id="slideR" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a6b"/><stop offset="1" stop-color="#d9362b"/></linearGradient>
<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc2ff" stop-opacity=".85"/><stop offset="1" stop-color="#4c8dff" stop-opacity="0"/></linearGradient>
<linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".07"/><stop offset=".35" stop-color="#fff" stop-opacity=".03"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#4c8dff" stop-opacity=".55"/><stop offset="1" stop-color="#4c8dff" stop-opacity="0"/></radialGradient>
<filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#000" flood-opacity=".45"/></filter>
<filter id="iconsh" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000" flood-opacity=".35"/></filter>
"""

def lines(x, y, w, widths, h=26, gap=24, color="#fff", op=1):
    out=[]; total=len(widths)*h+(len(widths)-1)*gap; yy=y-total/2
    for f in widths:
        lw=w*f; out.append(f'<rect x="{x-lw/2:.1f}" y="{yy:.1f}" width="{lw:.1f}" height="{h}" rx="{h/2}" fill="{color}" opacity="{op}"/>'); yy+=h+gap
    return "".join(out)

# --- B: NT monogram on blue
def NT():
    # geometric N and T, stroke width 92, cap height 340
    sw=92; top=342; bot=682
    nx=236
    n=(f'<path d="M{nx},{bot} V{top} H{nx+sw} L{nx+250},{bot-170} V{top} H{nx+250+sw} V{bot} H{nx+250} L{nx+sw},{top+170} V{bot} Z" fill="#fff"/>')
    tx=622; tw=250
    t=f'<path d="M{tx},{top} H{tx+tw} V{top+sw} H{tx+tw/2+sw/2} V{bot} H{tx+tw/2-sw/2} V{top+sw} H{tx} Z" fill="#fff"/>'
    return n+t
# --- A: one lyric slide on stage, red live dot
A_BG = "url(#bgDark)"
A = f"""
<ellipse cx="512" cy="540" rx="330" ry="270" fill="url(#glow)" opacity=".6"/>
<g filter="url(#sh)"><rect x="232" y="337" width="560" height="350" rx="44" fill="url(#slide)"/></g>
<g transform="translate(512 512) scale(.5) translate(-554 -512)">{NT()}</g>
<circle cx="742" cy="387" r="22" fill="#ff453a"/>
"""
B_BG = "url(#bgBlue)"
B = f"""<g filter="url(#iconsh)">{NT()}</g><circle cx="824" cy="682" r="0" fill="#ff453a"/>"""

# --- C: stacked slides in group colours (verse / chorus / bridge)
C_BG = "url(#bgDark)"
C = f"""
<ellipse cx="512" cy="590" rx="330" ry="270" fill="url(#glow)" opacity=".6"/>
<g transform="rotate(-10 512 512)" filter="url(#sh)"><rect x="262" y="300" width="500" height="312" rx="40" fill="url(#slideP)" opacity=".9"/></g>
<g transform="rotate(-4 512 512)" filter="url(#sh)"><rect x="250" y="355" width="520" height="325" rx="42" fill="url(#slideR)"/></g>
<g filter="url(#sh)"><rect x="232" y="412" width="560" height="350" rx="44" fill="url(#slide)"/></g>
{lines(512,587,400,[.86,1,.62],h=30,gap=30)}
"""
# --- D: spotlight beam onto slide
D_BG = "url(#bgDark)"
D = f"""
<path d="M452,150 H572 L800,760 H224 Z" fill="url(#beam)" opacity=".55"/>
<rect x="452" y="140" width="120" height="34" rx="17" fill="#cfe0ff"/>
<g filter="url(#sh)"><rect x="252" y="420" width="520" height="320" rx="42" fill="url(#slide)"/></g>
{lines(512,580,380,[.86,1,.62],h=28,gap=28)}
"""

V = {"a-nt-slide":(A_BG,A),"b-monogram":(B_BG,B),"c-stack":(C_BG,C),"d-spotlight":(D_BG,D)}
for name,(bg,body) in V.items():
    for shape,path in (("mac",MAC),("full",FULL)):
        sheen = f'<path d="{path}" fill="url(#sheen)"/>'
        stroke = f'<path d="{path}" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="3"/>' if shape=="mac" else ""
        drop = 'filter="url(#iconsh)"' if shape=="mac" else ""
        clip=f'<clipPath id="clip"><path d="{path}"/></clipPath>'
        svg=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs>{DEFS}{clip}</defs>
<path d="{path}" fill="{bg}" {drop}/><g clip-path="url(#clip)">{body}{sheen}</g>{stroke}</svg>'''
        open(f"{OUT}/{name}-{shape}.svg","w").write(svg)
print("ok")
