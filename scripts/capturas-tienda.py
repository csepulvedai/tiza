"""Capturas de 1920 x 1080 para la ficha de Microsoft Store. Muestran la interfaz real de la edición sin IA.
Uso: npm run tienda && python scripts/capturas-tienda.py"""
import json, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parent.parent
OUT = R / 'tienda/ficha'; OUT.mkdir(parents=True, exist_ok=True)
lam = json.loads(subprocess.run(['node', '-p', 'JSON.stringify(require("./web/laminas"))'], cwd=R, capture_output=True, encoding='utf8', check=True).stdout)
STUB = '''const n=()=>{};window.tiza={setPassthrough:n,focus:n,saveSettings:n,openFolder:n,hide:n,quit:n,watch:n,onScreenChanged:n,onCursor:c=>{window.cur=c},onCommand:n,
captureScreen:async()=>'',captureSave:async()=>({}),exportPdf:async()=>({}),loadSettings:async()=>({visto:true,clean:'manual',names:['Ana','Benjamín','Camila','Diego','Elisa','Felipe'].join(String.fromCharCode(10))}),
info:async()=>({version:'1.0.0',shortcuts:[],captures:0,ia:false})};'''
OBJ = "const T=__tiza,S=T.S,O=o=>S.screen.objs.push(o);"
with sync_playwright() as p:
    b = p.chromium.launch()
    def pagina(lamina):
        pg = b.new_context(viewport=dict(width=1280, height=720), device_scale_factor=1.5).new_page()
        pg.on('pageerror', lambda e: print('ERROR', e))
        pg.add_init_script(STUB)
        pg.goto((R / 'para-tienda/contenido/app/resources/app/renderer/index.html').as_uri()); pg.wait_for_timeout(700)
        pg.evaluate("h=>{const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:0';d.innerHTML=h;document.body.prepend(d);document.querySelector('#toast').style.display='none'}", lam[lamina])
        return pg
    def foto(pg, n): pg.wait_for_timeout(900); pg.screenshot(path=str(OUT / n))
    pg = pagina('placas')
    pg.evaluate("()=>{" + OBJ + "O({type:'arrow',color:'#ff3b30',size:7,x1:350,y1:438,x2:486,y2:438});O({type:'ellipse',color:'#ff3b30',size:5,x1:500,y1:392,x2:620,y2:506});O({type:'step',color:'#ff3b30',x:640,y:400,r:22,n:1});T.setTool('arrow');T.dirty()}")
    pg.mouse.move(1150, 650); foto(pg, 'captura-1-anotar.png')
    pg = pagina('placas')
    pg.evaluate("()=>{__tiza.S.spotlight=true;__tiza.setTool('cursor');__tiza.dirty()}")
    pg.mouse.move(1010, 220); pg.evaluate("()=>window.cur&&window.cur({x:1010,y:220})"); foto(pg, 'captura-2-foco.png')
    pg = pagina('valdivia')
    pg.evaluate("""()=>{const T=__tiza;T.toggleBoard(true);T.setBoardStyle('green');const O=o=>T.S.pages[0].objs.push(o),t=(text,x,y,fs,color)=>O({type:'text',text,x,y,fs,color,w:400,h:fs*1.25});
      t('Subducción',170,70,54,'#ffffff');O({type:'line',color:'#ffd60a',size:5,x1:170,y1:146,x2:470,y2:146});
      [['La placa de Nazca avanza',226],['Choca con la Sudamericana',306],['Se hunde y acumula energía',386]].forEach(([s,y],i)=>{O({type:'step',color:'#ffd60a',x:196,y,r:22,n:i+1});t(s,236,y-20,32,'#ffffff')});
      O({type:'arrow',color:'#ff9f0a',size:7,x1:420,y1:440,x2:420,y2:540});O({type:'rect',color:'#ff9f0a',size:5,x1:280,y1:560,x2:560,y2:640});t('Terremoto',336,576,36,'#ff9f0a');
      T.dirty();T.openWidget('timer');T.openWidget('picker')}""")
    pg.wait_for_timeout(300)
    pg.evaluate("()=>{document.querySelector('.timer [data-a=go]').click();document.querySelector('.picker [data-a=groups]').click();const p=document.querySelector('.picker');p.style.top=(720-p.offsetHeight-30)+'px'}")
    foto(pg, 'captura-3-pizarra.png')
    b.close()
