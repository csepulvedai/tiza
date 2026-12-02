'use strict';
/* Genera assets/icon.png a partir de un dibujo vectorial. Uso: npm run icono */
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect x="20" y="20" width="472" height="472" rx="112" fill="#1c1d21"/>
  <path d="M112 380c52-78 104-30 150-74s30-78 78-104" fill="none" stroke="#ffffff" stroke-width="30" stroke-linecap="round"/>
  <g transform="rotate(-40 362 176)">
    <rect x="286" y="140" width="170" height="72" rx="16" fill="#ffd166"/>
    <rect x="286" y="140" width="46" height="72" rx="16" fill="#f4b93f"/>
  </g>
</svg>`;

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const out = path.join(__dirname, '..', 'assets');
  fs.mkdirSync(out, { recursive: true });
  const tmp = path.join(out, '_icon.html');
  fs.writeFileSync(tmp, `<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden">${svg}</body></html>`, 'utf8');
  try {
    const win = new BrowserWindow({ width: 512, height: 512, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
    await win.loadFile(tmp);
    await new Promise((r) => setTimeout(r, 400));
    const img = (await win.webContents.capturePage()).resize({ width: 512, height: 512, quality: 'best' });
    fs.writeFileSync(path.join(out, 'icon.png'), img.toPNG());
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    fs.rmSync(tmp, { force: true });
    app.quit();
  }
});
