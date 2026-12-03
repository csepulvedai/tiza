"""Íconos del paquete y de la ficha de Microsoft Store, desde el dibujo vectorial de make-icon.js.
Uso: python scripts/iconos-tienda.py"""
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parent.parent
svg = re.search(r'`(<svg.*?</svg>)`', (R / 'scripts/make-icon.js').read_text('utf8'), re.S)[1]
OUT, FICHA = R / 'tienda/iconos', R / 'tienda/ficha'
OUT.mkdir(parents=True, exist_ok=True); FICHA.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    def png(ruta, w, h, lado, fondo='transparent'):
        pg.set_viewport_size(dict(width=w, height=h))
        pg.set_content(f'<body style="margin:0;height:100vh;display:grid;place-items:center;background:{fondo}"><div style="width:{lado}px;height:{lado}px">{svg.replace("<svg ", "<svg style=display:block ", 1)}</div>')
        pg.screenshot(path=str(ruta), omit_background=True)
    for nombre, w, h, r in [('Square150x150Logo', 150, 150, .66), ('Square71x71Logo', 71, 71, .75), ('Square310x310Logo', 310, 310, .6),
                            ('Wide310x150Logo', 310, 150, .66), ('Square44x44Logo', 44, 44, 1), ('StoreLogo', 50, 50, 1)]:
        for e in (100, 200, 400):
            W, H = w * e // 100, h * e // 100
            png(OUT / f'{nombre}.scale-{e}.png', W, H, round(min(W, H) * r))
    for t in (16, 24, 32, 48, 256):
        for s in ('', '_altform-unplated', '_altform-lightunplated'):
            png(OUT / f'Square44x44Logo.targetsize-{t}{s}.png', t, t, t)
    png(FICHA / 'logo-300.png', 300, 300, 300)
    png(FICHA / 'logo-1080.png', 1080, 1080, 760, '#f4f1ea')
    png(FICHA / 'poster-720x1080.png', 720, 1080, 480, '#f4f1ea')
    b.close()
print(len(list(OUT.glob('*.png'))), 'íconos')
