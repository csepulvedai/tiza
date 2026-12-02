'use strict';
/* Fotografía la interfaz real de Tiza sobre una lámina de ejemplo. Uso (PowerShell): electron web/fotos.js */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const laminas = require('./laminas');
app.setPath('userData', path.join(os.tmpdir(), 'tiza-fotos'));
const out = path.join(__dirname, 'img');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  let code = 0;
  try {
    fs.mkdirSync(out, { recursive: true });
    const win = new BrowserWindow({ width: 1280, height: 720, useContentSize: true, show: false, frame: false, webPreferences: { offscreen: true, preload: path.join(__dirname, 'fotos-preload.js') } });
    await win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
    await wait(800);
    const js = (s) => win.webContents.executeJavaScript(s);
    const shot = async (name) => {
      await js("document.querySelector('#toast').style.display = 'none'");
      await wait(700);
      fs.writeFileSync(path.join(out, name), (await win.webContents.capturePage()).toJPEG(86));
    };
    await js(`(() => { const d = document.createElement('div'); d.id = 'lamina'; d.style.cssText = 'position:fixed;inset:0;z-index:0'; d.innerHTML = ${JSON.stringify(laminas.placas)}; document.body.prepend(d); })()`);

    // 1. Panel de preguntas de la IA sobre la lámina
    await js(`(async () => { const T = __tiza, O = (o) => T.S.screen.objs.push(o);
      O({ type: 'arrow', color: '#ff3b30', size: 7, x1: 350, y1: 438, x2: 486, y2: 438 });
      O({ type: 'ellipse', color: '#ff3b30', size: 5, x1: 500, y1: 392, x2: 620, y2: 506 });
      T.setTool('cursor'); T.dirty(); T.aiQuestions({ x: 0, y: 0, w: 1280, h: 720 }); })()`);
    await wait(900);
    await js(`(() => { const w = document.querySelector('.widget.aiq'); w.querySelectorAll('.q-alt')[1].click(); w.querySelector('[data-a="reveal"]').click(); w.style.left = (1280 - w.offsetWidth - 36) + 'px'; w.style.top = '110px'; })()`);
    await shot('preguntas-ia.jpg');
    await js("document.querySelector('.widget.aiq [data-close]').click()");

    // 2. Pizarra verde con temporizador y grupos
    await js(`(() => { const T = __tiza; T.toggleBoard(true); T.setBoardStyle('green');
      const O = (o) => T.S.pages[0].objs.push(o), t = (text, x, y, fs, color) => O({ type: 'text', text, x, y, fs, color, w: 400, h: fs * 1.25 });
      t('Subducción', 170, 70, 54, '#ffffff');
      O({ type: 'line', color: '#ffd60a', size: 5, x1: 170, y1: 146, x2: 470, y2: 146 });
      O({ type: 'step', color: '#ffd60a', x: 196, y: 226, r: 22, n: 1 }); t('La placa de Nazca avanza', 236, 206, 32, '#ffffff');
      O({ type: 'step', color: '#ffd60a', x: 196, y: 306, r: 22, n: 2 }); t('Choca con la Sudamericana', 236, 286, 32, '#ffffff');
      O({ type: 'step', color: '#ffd60a', x: 196, y: 386, r: 22, n: 3 }); t('Se hunde y acumula energía', 236, 366, 32, '#ffffff');
      O({ type: 'arrow', color: '#ff9f0a', size: 7, x1: 420, y1: 440, x2: 420, y2: 540 });
      O({ type: 'rect', color: '#ff9f0a', size: 5, x1: 280, y1: 560, x2: 560, y2: 640 }); t('Terremoto', 336, 576, 36, '#ff9f0a');
      T.dirty(); T.openWidget('timer'); T.openWidget('picker'); })()`);
    await wait(300);
    await js(`(() => { document.querySelector('.timer [data-a="go"]').click(); document.querySelector('.picker [data-a="groups"]').click();
      const p = document.querySelector('.picker'); p.style.top = (720 - p.offsetHeight - 30) + 'px'; })()`);
    await wait(1200);
    await shot('pizarra.jpg');
    console.log('fotos listas');
  } catch (e) { fs.writeFileSync(path.join(out, 'error.txt'), String(e.stack || e)); code = 1; } finally { app.exit(code); }
});
