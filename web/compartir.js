const { app, BrowserWindow } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
app.setPath('userData', path.join(os.tmpdir(), 'tiza-fotos'));
const [src, out] = process.argv.slice(-2);
app.whenReady().then(async () => {
  let code = 0;
  try {
    const win = new BrowserWindow({ width: 1200, height: 630, useContentSize: true, show: false, frame: false, webPreferences: { offscreen: true } });
    await win.loadFile(src);
    // Composición para compartir: título a la izquierda y la lámina anotada a la derecha.
    await win.webContents.executeJavaScript(`(async () => {
      const s = document.createElement('style');
      s.textContent = 'html{overflow:hidden}#tiza-web .tz-hero{position:fixed;inset:0;z-index:99;padding:44px 0}#tiza-web .tz-ancho{max-width:none}#tiza-web .tz-marca{margin-bottom:26px;font-size:34px}#tiza-web .tz-entrada{display:block;margin:0;width:430px}#tiza-web .tz-entrada h1{font-size:78px}#tiza-web .tz-entrada div *{display:none}#tiza-web .tz-entrada div::after{content:"Aplicación gratuita para Windows";display:block;font-size:25px;margin-top:26px}#tiza-web .tz-marco{position:absolute;left:520px;top:118px;width:700px}#tiza-web .tz-pie{display:none}#tiza-web .tz-barra{zoom:.68}';
      s.textContent = s.textContent.replace(/([^;{}]+:[^;{}]+)(?=[;}])/g, '$1 !important'); document.body.appendChild(s); document.querySelector('#tiza-web').style.overflow = 'visible';
      await document.fonts.ready; window.scrollTo(0, 0); window.dispatchEvent(new Event('resize'));
    })()`);
    await new Promise((r) => setTimeout(r, 5000));
    const img = (await win.webContents.capturePage()).resize({ width: 1200, height: 630 });
    fs.writeFileSync(out, img.toJPEG(88));
  } catch (e) { fs.writeFileSync(out + '.txt', String(e.stack || e)); code = 1; } finally { app.exit(code); }
});
