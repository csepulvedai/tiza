'use strict';
/*
 * Tiza — proceso principal.
 * Crea una ventana transparente, siempre encima, del tamaño de la pantalla.
 * Mientras no se dibuja, la ventana deja pasar los clics a lo que está debajo.
 */
const {
  app, BrowserWindow, globalShortcut, ipcMain, screen, desktopCapturer,
  Tray, Menu, nativeImage, shell, clipboard,
} = require('electron');
const path = require('path');
const fs = require('fs');

// La edición para Microsoft Store va sin asistente de IA (campo "edicion" de package.json
// en el paquete, o --tienda al probarla desde el código).
const TIENDA = require('./package.json').edicion === 'tienda' || process.argv.includes('--tienda');
const ia = TIENDA ? null : require('./ia');

const SELFTEST = process.argv.includes('--selftest');
// La prueba automática usa un perfil aparte para no tocar los ajustes reales.
if (SELFTEST) app.setPath('userData', path.join(require('os').tmpdir(), 'tiza-prueba'));

let win = null;
let tray = null;
let displayId = null;
let pollTimer = null;
let lastCursor = '';
let visible = true;
const session = { captures: [] };
const shortcutState = [];

const DEFAULT_SHORTCUTS = [
  ['toggle-draw', 'Control+Alt+D', 'Dibujar / volver al cursor'],
  ['zoom', 'Control+Alt+Z', 'Zoom'],
  ['lens', 'Control+Alt+L', 'Lupa'],
  ['spotlight', 'Control+Alt+F', 'Foco'],
  ['curtain', 'Control+Alt+C', 'Cortina'],
  ['board', 'Control+Alt+P', 'Pizarra'],
  ['clear', 'Control+Alt+X', 'Borrar todo'],
  ['capture', 'Control+Alt+S', 'Captura de pantalla'],
  ['toggle-visible', 'Control+Alt+H', 'Ocultar o mostrar Tiza'],
];

/* ---------- ajustes ---------- */
const settingsFile = () => path.join(app.getPath('userData'), 'ajustes.json');
function loadSettings() {
  try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; }
}
function saveSettings(data) {
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(data, null, 2), 'utf8');
  } catch (err) { console.error('No se pudieron guardar los ajustes:', err.message); }
}

/* ---------- pantalla ---------- */
function currentDisplay() {
  const all = screen.getAllDisplays();
  return all.find((d) => d.id === displayId) || screen.getPrimaryDisplay();
}
function placeOnDisplay(d) {
  displayId = d.id;
  if (!win) return;
  win.setBounds(d.bounds);
  win.setAlwaysOnTop(true, 'screen-saver');
}

function createWindow() {
  const d = currentDisplay();
  displayId = d.id;
  win = new BrowserWindow({
    ...d.bounds,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    title: 'Tiza',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setIgnoreMouseEvents(true);
  win.setMenu(null);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    win.showInactive();
    win.setBounds(currentDisplay().bounds);
    if (SELFTEST) runSelfTest(); else startCursorPolling();
  });
  win.on('closed', () => { win = null; });
}

/* La posición del cursor se consulta desde aquí porque, cuando la ventana
   deja pasar los clics, el navegador interno no recibe el movimiento. */
function startCursorPolling() {
  clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (!win || !visible) return;
    const p = screen.getCursorScreenPoint();
    const b = win.getBounds();
    const key = `${p.x},${p.y}`;
    if (key === lastCursor) return;
    lastCursor = key;
    win.webContents.send('cursor', { x: p.x - b.x, y: p.y - b.y });
  }, 16);
}

function setVisible(v) {
  visible = v;
  if (!win) return;
  if (v) { win.showInactive(); win.setAlwaysOnTop(true, 'screen-saver'); }
  else win.hide();
  buildTray();
}

/* ---------- capturas ---------- */
async function grabDisplay() {
  const d = currentDisplay();
  const size = {
    width: Math.round(d.size.width * d.scaleFactor),
    height: Math.round(d.size.height * d.scaleFactor),
  };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size });
  const src = sources.find((s) => String(s.display_id) === String(d.id)) || sources[0];
  if (!src) throw new Error('No se encontró la pantalla');
  return src.thumbnail;
}
const pad = (n) => String(n).padStart(2, '0');
function todayFolder() {
  const t = new Date();
  const dir = SELFTEST ? path.join(__dirname, 'prueba', 'capturas') : path.join(app.getPath('pictures'), 'Tiza',
    `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function stamp() {
  const t = new Date();
  return `${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}`;
}

const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

/* Arma el PDF de apuntes. Si llega "notes" (apuntes inteligentes), agrega portada con
   resumen, una explicación por captura y un cierre con glosario y preguntas de repaso. */
async function exportPdf(notes) {
  if (!session.captures.length) return { ok: false, reason: 'sin-capturas' };
  const dir = todayFolder();
  const t = new Date();
  const fecha = t.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const total = session.captures.length;
  const byNum = new Map(((notes && notes.capturas) || []).map((c) => [Number(c.numero), c]));
  const pages = session.captures.map((c, i) => {
    const n = byNum.get(i + 1);
    return `
    <section class="cap">
      <header><b>${esc(n ? n.titulo : 'Apuntes de la clase')}</b><span>${esc(fecha)}</span><span>Captura ${i + 1} de ${total} · ${c.time}</span></header>
      <img src="${'file:///' + c.file.replace(/\\/g, '/').replace(/#/g, '%23')}">
      ${n ? `<p class="exp">${esc(n.explicacion)}</p>` : ''}
    </section>`;
  }).join('');
  const portada = notes ? `
    <section class="texto">
      <p class="sobre">Apuntes de la clase · ${esc(fecha)}</p>
      <h1>${esc(notes.titulo)}</h1>
      ${notes.resumen.map((p) => `<p>${esc(p)}</p>`).join('')}
      <p class="nota">Resumen y explicaciones elaborados con apoyo de inteligencia artificial (${esc(notes.credito)}) a partir de las capturas de la clase. Conviene contrastarlos con lo visto en clase.</p>
    </section>` : '';
  const cierre = notes && (notes.glosario.length || notes.preguntas.length) ? `
    <section class="texto">
      ${notes.glosario.length ? `<h2>Glosario</h2><dl>${notes.glosario.map((g) => `<dt>${esc(g.termino)}</dt><dd>${esc(g.definicion)}</dd>`).join('')}</dl>` : ''}
      ${notes.preguntas.length ? `<h2>Preguntas de repaso</h2><ol>${notes.preguntas.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>` : ''}
    </section>` : '';
  const html = `<!doctype html><meta charset="utf-8"><style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; } body { margin: 0; font-family: 'Segoe UI', sans-serif; color: #222; }
    section { page-break-after: always; }
    section:last-child { page-break-after: auto; }
    section.cap { height: 189mm; display: flex; flex-direction: column; }
    header { display: flex; gap: 14px; justify-content: space-between; font-size: 10pt; padding-bottom: 3mm; color: #555; }
    header b { color: #111; font-size: 11pt; }
    img { flex: 1; min-height: 0; width: 100%; object-fit: contain; border: 0.3mm solid #ddd; }
    .exp { margin: 3mm 0 0; font-size: 10.5pt; line-height: 1.4; }
    section.texto { padding: 6mm 22mm; font-size: 12pt; line-height: 1.55; }
    .sobre { color: #666; font-size: 10pt; text-transform: uppercase; letter-spacing: .06em; margin: 0 0 2mm; }
    h1 { font-size: 26pt; line-height: 1.15; margin: 0 0 7mm; } h2 { font-size: 15pt; margin: 8mm 0 3mm; }
    dt { font-weight: 700; margin-top: 2.5mm; } dd { margin: 0; } li { margin-bottom: 2.5mm; }
    .nota { margin-top: 9mm; padding-top: 3mm; border-top: 0.3mm solid #ccc; color: #666; font-size: 9.5pt; }
  </style>${portada}${pages}${cierre}`;
  const tmp = path.join(dir, `_apuntes-${stamp()}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  try {
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ landscape: true, pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
    const out = path.join(dir, `apuntes-clase-${notes ? 'ia-' : ''}${stamp()}.pdf`);
    fs.writeFileSync(out, pdf);
    if (!SELFTEST) shell.showItemInFolder(out);
    return { ok: true, file: out, count: total };
  } finally {
    w.destroy();
    fs.rmSync(tmp, { force: true });
  }
}

/* ---------- limpieza inteligente ----------
   Mientras la interfaz lo pide, se compara una miniatura de la pantalla con la
   que había al empezar. Si cambió una parte importante (otra diapositiva, scroll,
   otra ventana), se avisa para que las anotaciones se borren solas. */
let watchTimer = null;
let watchBase = null;
let watchBusy = false;
function stopWatch() { clearInterval(watchTimer); watchTimer = null; watchBase = null; }
async function watchTick() {
  if (watchBusy || !win || !visible) return;
  watchBusy = true;
  const mine = watchTimer;
  try {
    const d = currentDisplay();
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 320, height: 200 } });
    const src = sources.find((x) => String(x.display_id) === String(d.id)) || sources[0];
    const bmp = src ? src.thumbnail.toBitmap() : null;
    if (!bmp || watchTimer !== mine) return;
    if (!watchBase || watchBase.length !== bmp.length) { watchBase = bmp; return; }
    // Dos señales: muchos puntos con cambio claro (otra diapositiva, scroll) o un
    // cambio leve pero generalizado (fondos parecidos). Un video pequeño, el reloj
    // o un aviso no alcanzan ninguno de los dos umbrales.
    let changed = 0, total = 0, sum = 0;
    for (let i = 0; i < bmp.length; i += 8) {
      const diff = Math.abs(bmp[i] - watchBase[i]) + Math.abs(bmp[i + 1] - watchBase[i + 1]) + Math.abs(bmp[i + 2] - watchBase[i + 2]);
      total++; sum += diff;
      if (diff > 36) changed++;
    }
    if (changed / total > 0.10 || sum / total > 14) { stopWatch(); win.webContents.send('screen-changed'); }
  } catch { /* se reintenta en el siguiente ciclo */ } finally { watchBusy = false; }
}
ipcMain.on('watch', (_e, on) => {
  stopWatch();
  if (on) { watchTimer = setInterval(watchTick, 600); setTimeout(watchTick, 200); }
});

/* ---------- comunicación con la interfaz ---------- */
ipcMain.on('passthrough', (_e, v) => { if (win) win.setIgnoreMouseEvents(!!v); });
ipcMain.on('focus', (_e, v) => {
  if (!win) return;
  if (v) { win.setAlwaysOnTop(true, 'screen-saver'); win.focus(); }
  else if (win.isFocused()) win.blur();
});
ipcMain.handle('capture-screen', async () => (await grabDisplay()).toJPEG(92).toString('base64'));
ipcMain.handle('capture-save', async () => {
  const img = await grabDisplay();
  const file = path.join(todayFolder(), `captura-${stamp()}.png`);
  fs.writeFileSync(file, img.toPNG());
  if (!SELFTEST) clipboard.writeImage(img);
  const t = new Date();
  session.captures.push({ file, time: `${pad(t.getHours())}:${pad(t.getMinutes())}` });
  return { file, count: session.captures.length };
});
ipcMain.handle('export-pdf', () => exportPdf());
if (ia) ia.init({
  captures: () => session.captures,
  jpegOf: (file, maxWidth) => {
    const img = nativeImage.createFromPath(file);
    const w = img.getSize().width;
    return (w > maxWidth ? img.resize({ width: maxWidth, quality: 'good' }) : img).toJPEG(80).toString('base64');
  },
  exportPdf,
});
ipcMain.handle('load-settings', () => loadSettings());
ipcMain.on('save-settings', (_e, data) => saveSettings(data));
ipcMain.handle('info', () => ({
  version: app.getVersion(),
  ia: !!ia,
  shortcuts: shortcutState,
  captures: session.captures.length,
  displays: screen.getAllDisplays().length,
}));
ipcMain.on('open-folder', () => shell.openPath(todayFolder()));
ipcMain.on('hide', () => setVisible(false));
ipcMain.on('quit', () => app.quit());

/* ---------- atajos globales ---------- */
function registerShortcuts() {
  globalShortcut.unregisterAll();
  shortcutState.length = 0;
  const custom = loadSettings().shortcuts || {};
  for (const [id, def, label] of DEFAULT_SHORTCUTS) {
    const accel = custom[id] || def;
    let ok = false;
    try {
      ok = globalShortcut.register(accel, () => {
        if (id === 'toggle-visible') return setVisible(!visible);
        if (!visible) setVisible(true);
        if (win) win.webContents.send('command', id);
      });
    } catch { ok = false; }
    shortcutState.push({ id, accel: accel.replace('Control', 'Ctrl'), label, ok });
  }
}

/* ---------- bandeja del sistema ---------- */
function buildTray() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  if (!tray) {
    let img = nativeImage.createFromPath(iconPath);
    if (img.isEmpty()) return;
    img = img.resize({ width: 16, height: 16, quality: 'best' });
    tray = new Tray(img);
    tray.setToolTip('Tiza — anotación en pantalla · Prof. Cristian Sepúlveda-Irribarra');
    tray.on('click', () => setVisible(!visible));
  }
  const displays = screen.getAllDisplays();
  const menu = Menu.buildFromTemplate([
    { label: visible ? 'Ocultar Tiza' : 'Mostrar Tiza', click: () => setVisible(!visible) },
    { type: 'separator' },
    ...(displays.length > 1 ? [{
      label: 'Usar en la pantalla',
      submenu: displays.map((d, i) => ({
        label: `Pantalla ${i + 1} (${d.size.width}×${d.size.height})`,
        type: 'radio',
        checked: d.id === displayId,
        click: () => placeOnDisplay(d),
      })),
    }] : []),
    { label: 'Abrir carpeta de capturas', click: () => shell.openPath(todayFolder()) },
    { label: 'Exportar apuntes de la clase (PDF)', click: () => exportPdf() },
    { label: 'Atajos de teclado', click: () => { setVisible(true); win && win.webContents.send('command', 'help'); } },
    { type: 'separator' },
    { label: 'Salir', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
}

/* ---------- prueba automática (npm run prueba) ---------- */
function runSelfTest() {
  require('./scripts/selftest')({ win, grabDisplay, shortcutState, ia });
}

/* ---------- arranque ---------- */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => setVisible(true));
  app.whenReady().then(() => {
    createWindow();
    registerShortcuts();
    buildTray();
    screen.on('display-metrics-changed', () => placeOnDisplay(currentDisplay()));
    screen.on('display-removed', () => { placeOnDisplay(screen.getPrimaryDisplay()); buildTray(); });
    screen.on('display-added', () => buildTray());
  });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); clearInterval(pollTimer); });
  app.on('window-all-closed', () => app.quit());
}
