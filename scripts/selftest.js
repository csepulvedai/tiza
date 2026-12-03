'use strict';
/*
 * Prueba automática de Tiza (npm run prueba).
 * Simula el uso real: paso de clics, dibujo con el mouse, teclado, zoom,
 * pizarra, captura y exportación a PDF. Deja imágenes e informe en /prueba.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { app, ipcMain } = require('electron');

/* Servidor local que imita las respuestas de Gemini y de Claude, para probar el
   asistente de IA sin usar una clave real ni enviar nada a internet. */
function startMock() {
  const seen = [];
  const answers = {
    questions: { tema: 'Tema de prueba', preguntas: [1, 2, 3].map((n) => ({ pregunta: `¿Pregunta ${n}?`, alternativas: ['Uno', 'Dos', 'Tres', 'Cuatro'], correcta: n % 4, explicacion: `Explicación ${n}` })) },
    clean: { bloques: [{ texto: 'Hola clase', x: 100, y: 200, alto: 300 }] },
    notes: {
      titulo: 'Clase de prueba', resumen: ['Primer párrafo del resumen.', 'Segundo párrafo.'],
      capturas: [{ numero: 1, titulo: 'Primera captura', explicacion: 'Explica la primera.' }, { numero: 2, titulo: 'Segunda captura', explicacion: 'Explica la segunda.' }],
      glosario: [{ termino: 'Tiza', definicion: 'Herramienta de anotación.' }], preguntas: ['¿Qué se vio en la clase?'],
    },
  };
  const pick = (text) => (/Transcribe/.test(text) ? 'clean' : /capturas de la clase/.test(text) ? 'notes' : 'questions');
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null;
      seen.push({ method: req.method, url: req.url, headers: req.headers, body });
      const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      const key = req.headers['x-goog-api-key'] || req.headers['x-api-key'];
      if (key === 'clave-mala') return send(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid key' } });
      if (req.url.startsWith('/v1beta/models?')) {
        return send(200, { models: [
          { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/gemini-3.8-flash-tts', displayName: 'TTS', supportedGenerationMethods: ['generateContent'] },
          { name: 'models/text-embedding-9', displayName: 'Embedding', supportedGenerationMethods: ['embedContent'] },
        ] });
      }
      if (/^\/v1beta\/models\/.+:generateContent/.test(req.url)) {
        const text = body.contents[0].parts.at(-1).text;
        return send(200, { candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(answers[pick(text)]) }] }, finishReason: 'STOP' }] });
      }
      if (req.url.startsWith('/v1/models')) {
        return send(200, { data: [
          { type: 'model', id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5', created_at: '2026-01-01T00:00:00Z' },
          { type: 'model', id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', created_at: '2026-01-01T00:00:00Z' },
        ], has_more: false, first_id: 'claude-haiku-5-5', last_id: 'claude-opus-5-5' });
      }
      if (req.url.startsWith('/v1/messages')) {
        const text = body.messages[0].content.at(-1).text;
        return send(200, { id: 'msg_prueba', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: JSON.stringify(answers[pick(text)]) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } });
      }
      return send(404, { error: { message: 'no existe' } });
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, seen, close: () => server.close() })));
}

module.exports = async function selftest({ win, grabDisplay, shortcutState, ia }) {
  const outDir = path.join(__dirname, '..', 'prueba');
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const wc = win.webContents;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = (code) => wc.executeJavaScript(code);
  const shot = async (name) => fs.writeFileSync(path.join(outDir, name), (await wc.capturePage()).toPNG());
  const errores = [];
  const checks = [];
  const check = (nombre, ok, detalle = '') => checks.push({ nombre, ok: !!ok, detalle: String(detalle) });

  wc.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errores.push(String(e.message)); });
  let passthrough = null;
  ipcMain.on('passthrough', (_e, v) => { passthrough = !!v; });

  const mouse = (type, x, y, extra = {}) => wc.sendInputEvent({ type, x, y, button: 'left', clickCount: 1, ...extra });
  const drag = async (x1, y1, x2, y2, mods = []) => {
    mouse('mouseMove', x1, y1); mouse('mouseDown', x1, y1, { modifiers: mods });
    for (let i = 1; i <= 12; i++) { mouse('mouseMove', x1 + (x2 - x1) * i / 12, y1 + (y2 - y1) * i / 12, { modifiers: ['leftButtonDown', ...mods] }); await wait(8); }
    mouse('mouseUp', x2, y2, { modifiers: mods }); await wait(60);
  };
  const click = async (x, y) => { mouse('mouseMove', x, y); mouse('mouseDown', x, y); mouse('mouseUp', x, y); await wait(80); };
  const key = async (keyCode, modifiers = []) => {
    wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers }); wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers }); await wait(80);
  };
  const center = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const state = () => js(`(() => { const S = __tiza.S; return { tool: S.tool, n: S.screen.objs.length, tipos: S.screen.objs.map(o => o.type), pt: S.passthrough, cap: S.captured, zoom: S.zoom, s: S.view.s, frozen: !!S.frozen, surface: S.surface, pages: S.pages.length, boardN: S.pages[S.page].objs.length }; })()`);

  try {
    await wait(900);
    await js(`document.querySelectorAll('.widget [data-close]').forEach(b => b.click()); __tiza.S.clean = 'manual';`);
    const size = await js('({ W: innerWidth, H: innerHeight, DPR: devicePixelRatio })');

    // 1. Paso de clics: sobre la barra la ventana atiende, fuera de ella deja pasar.
    wc.send('cursor', { x: size.W - 200, y: size.H - 200 }); await wait(120);
    let st = await state();
    check('Arranca en modo cursor dejando pasar los clics', st.tool === 'cursor' && st.pt === true);
    const pen = await center('[data-act="pen"]');
    wc.send('cursor', pen); await wait(120);
    check('Al pasar sobre la barra, Tiza atiende los clics', passthrough === false);
    wc.send('cursor', { x: size.W - 200, y: size.H - 200 }); await wait(120);
    check('Al salir de la barra, los clics vuelven a pasar', passthrough === true);

    // 2. Dibujo con el mouse.
    wc.send('cursor', pen); await wait(80);
    await click(pen.x, pen.y);
    st = await state();
    check('Clic en Lápiz activa el modo dibujo', st.tool === 'pen' && st.cap === true && st.pt === false, JSON.stringify(st));
    await drag(300, 240, 620, 300);
    st = await state();
    check('Arrastrar dibuja un trazo', st.n === 1 && st.tipos[0] === 'pen', JSON.stringify(st));
    await key('F'); await drag(320, 520, 640, 400);
    await key('C'); await drag(700, 200, 980, 360, ['alt']);
    await key('O'); await drag(700, 400, 980, 540);
    await key('R'); await drag(300, 340, 640, 340);
    await key('N'); await click(1060, 240); await click(1060, 320);
    st = await state();
    check('Atajos de teclado y figuras', st.n === 7 && st.tipos.join() === 'pen,arrow,rect,ellipse,hl,step,step', st.tipos.join());
    await key('T'); await click(300, 150); await wait(150);
    for (const ch of 'Año 2026: ¿qué pasó?') wc.sendInputEvent({ type: 'char', keyCode: ch });
    await wait(120); await key('Enter');
    st = await state();
    const txt = await js(`(__tiza.S.screen.objs.find(o => o.type === 'text') || {}).text`);
    check('Texto con tildes y ñ', txt === 'Año 2026: ¿qué pasó?', txt);
    await key('Z', ['control']);
    check('Deshacer quita el último objeto', (await state()).n === st.n - 1);
    await key('Y', ['control']);
    check('Rehacer lo devuelve', (await state()).n === st.n);
    await key('B'); await drag(1040, 300, 1080, 340);
    check('El borrador elimina lo que toca', (await state()).n === st.n - 1);
    await js(`__tiza.openPop('style', document.querySelector('[data-act="style"]'))`);
    await wait(200); await shot('1-anotaciones.png');
    await js('__tiza.closePops()');

    // 3. Zoom: las anotaciones hechas con zoom deben quedar en su lugar al salir.
    wc.send('cursor', { x: 640, y: 400 }); await wait(60);
    await js(`__tiza.toggleZoom('full')`); await wait(1300);
    st = await state();
    check('Zoom congela la pantalla y acerca', st.zoom === 'full' && st.frozen && Math.abs(st.s - 2) < 0.05, JSON.stringify(st));
    await key('L'); await drag(500, 300, 760, 300);
    const lineZoom = await js(`(() => { const o = __tiza.S.screen.objs.at(-1); return { t: o.type, w: Math.abs(o.x2 - o.x1) }; })()`);
    check('Dibujar con zoom guarda la medida real', lineZoom.t === 'line' && Math.abs(lineZoom.w - 130) < 6, JSON.stringify(lineZoom));
    await shot('2-zoom.png');
    await key('Escape'); await wait(900);
    st = await state();
    check('Esc sale del zoom y conserva la anotación', st.zoom === null && !st.frozen && st.s === 1 && st.tipos.at(-1) === 'line', JSON.stringify(st));

    // 4. Lupa y foco.
    await js(`__tiza.toggleZoom('lens')`); await wait(900);
    check('Lupa activa', (await state()).zoom === 'lens');
    await shot('3-lupa.png');
    await js(`__tiza.toggleZoom('lens')`); await wait(200);
    await key('V');
    st = await state();
    check('V vuelve al cursor y deja pasar los clics', st.tool === 'cursor' && st.cap === false);

    // 5. Captura y PDF (en la prueba se guardan dentro de /prueba, sin tocar el portapapeles).
    await js('__tiza.capture()'); await wait(1500);
    await js('__tiza.capture()'); await wait(1500);
    const caps = fs.existsSync(path.join(outDir, 'capturas')) ? fs.readdirSync(path.join(outDir, 'capturas')).filter((f) => f.endsWith('.png')) : [];
    check('Capturas guardadas en disco', caps.length === 2, caps.join());
    await js('__tiza.exportPdf()'); await wait(3500);
    const pdfs = fs.existsSync(path.join(outDir, 'capturas')) ? fs.readdirSync(path.join(outDir, 'capturas')).filter((f) => f.endsWith('.pdf')) : [];
    const pdfSize = pdfs.length ? fs.statSync(path.join(outDir, 'capturas', pdfs[0])).size : 0;
    check('PDF de apuntes generado', pdfs.length === 1 && pdfSize > 20000, `${pdfs.join()} ${pdfSize} bytes`);

    // 5b. Las anotaciones se borran solas: por tiempo y al cambiar la pantalla.
    await js(`__tiza.S.clean = 'timed'; __tiza.S.fadeSecs = 1; __tiza.setTool('pen')`);
    const antes = (await state()).n;
    await drag(300, 600, 600, 640);
    const temporal = await js('({ eph: __tiza.S.eph.length, n: __tiza.S.screen.objs.length })');
    await wait(2300);
    const despues = await js('({ eph: __tiza.S.eph.length, n: __tiza.S.screen.objs.length })');
    check('Tinta temporal: el trazo se borra solo', temporal.eph === 1 && temporal.n === antes && despues.eph === 0 && despues.n === antes, JSON.stringify({ temporal, despues }));
    await js(`__tiza.S.clean = 'smart'; __tiza.setTool('cursor')`);
    await wait(1500);
    check('Limpieza inteligente: sin cambios en pantalla no borra nada', (await state()).n === antes && await js('__tiza.S.watching'));
    // Se simula otra diapositiva pintando un fondo distinto por debajo de las anotaciones:
    // el vigilante compara la pantalla real, así que debe notarlo y avisar.
    await js(`(() => { const c = document.getElementById('fx').getContext('2d'); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#2b4a6f'; c.fillRect(0, 0, 9999, 9999); c.restore(); })()`);
    await wait(2400);
    const limpio = (await state()).n;
    fs.writeFileSync(path.join(outDir, '4b-cambio-de-pantalla.png'), (await grabDisplay()).resize({ width: 640 }).toPNG());
    await js('__tiza.dirty()');
    check('Limpieza inteligente: al cambiar la pantalla se borran las anotaciones', limpio === 0, 'objetos restantes: ' + limpio);
    await js('__tiza.undo()'); await wait(100);
    check('Ctrl+Z recupera lo que borró la limpieza', (await state()).n === antes);
    await js(`__tiza.S.clean = 'manual'; __tiza.syncWatch()`);

    // 6. Pizarra con páginas y herramientas de aula.
    await js(`__tiza.setBoardStyle('grid')`); await wait(200);
    await key('P'); await drag(300, 300, 700, 420);
    const add = await center('#pager [data-p="add"]'); await click(add.x, add.y);
    st = await state();
    check('Pizarra: páginas independientes', st.surface === 'board' && st.pages === 2 && st.boardN === 0 && st.n >= 7, JSON.stringify(st));
    const prev = await center('#pager [data-p="prev"]'); await click(prev.x, prev.y);
    check('Pizarra: la página anterior conserva su dibujo', (await state()).boardN === 1);
    await js(`__tiza.openWidget('timer'); __tiza.openWidget('picker'); __tiza.openWidget('qr'); __tiza.openWidget('banner');`);
    await wait(200);
    await js(`(() => { const i = document.querySelector('.qr input'); i.value = 'https://www.example.com'; i.dispatchEvent(new Event('input')); const t = document.querySelector('.picker textarea'); t.value = 'Ana\\nBenjamín\\nCamila\\nDiego\\nElisa\\nFelipe\\nGabriela'; document.querySelector('.picker [data-a="groups"]').click(); document.querySelector('.timer [data-a="go"]').click(); })()`);
    await wait(1300);
    const w = await js(`({ qr: !!document.querySelector('.qr .code svg'), grupos: document.querySelector('.picker .result').textContent, reloj: document.querySelector('.timer .clock').textContent })`);
    check('Código QR generado', w.qr);
    check('Formación de grupos', /Grupo 1: .+\nGrupo 2: /.test(w.grupos), w.grupos.replace(/\n/g, ' | '));
    check('Temporizador corriendo', w.reloj === '04:59' || w.reloj === '04:58', w.reloj);
    await shot('4-pizarra-y-aula.png');
    await js(`document.querySelectorAll('.widget [data-close]').forEach(b => b.click()); __tiza.toggleBoard(false);`);
    await wait(200);

    // 6b. Borrador: opción de borrar todo de una vez al presionarlo.
    await js(`__tiza.setTool('cursor'); __tiza.closePops()`);
    const conObjetos = (await state()).n;
    const goma = await center('[data-act="eraser"]');
    await click(goma.x, goma.y);
    check('El borrador abre sus opciones', (await state()).tool === 'eraser' && await js(`!!document.querySelector('[data-pop="eraser"]')`));
    let op = await center('[data-do="eraseall"]'); await click(op.x, op.y);
    check('Se puede activar "borra todo al presionarlo"', await js('__tiza.S.eraseAll') === true && (await state()).n === conObjetos);
    await click(goma.x, goma.y);
    check('Con la opción activa, un clic en el borrador borra todo', (await state()).n === 0 && conObjetos > 0, `antes ${conObjetos}`);
    await js('__tiza.undo()'); await wait(80);
    check('Ctrl+Z recupera lo borrado de una vez', (await state()).n === conObjetos);
    op = await center('[data-do="eraseall"]'); await click(op.x, op.y);
    check('La opción se puede desactivar', await js('__tiza.S.eraseAll') === false);
    await js(`__tiza.closePops(); __tiza.setTool('cursor')`);

    // 6c. Asistente de IA contra un servidor simulado (sin clave real ni internet).
    if (ia) {
    const mock = await startMock();
    ia.setBases({ gemini: mock.url, claude: mock.url });
    const aiop = (name, data) => js(`window.tiza.ai(${JSON.stringify(name)}, ${JSON.stringify(data || {})})`);
    const last = (re) => [...mock.seen].reverse().find((q) => re.test(q.url));
    let res = await aiop('status');
    check('IA: sin clave, las funciones están inactivas', res.ok && res.data.ready === false);
    res = await aiop('connect', { provider: 'gemini', key: 'clave-mala' });
    check('IA: una clave incorrecta se informa con claridad', !res.ok && /clave/i.test(res.error), res.error);
    res = await aiop('connect', { provider: 'gemini', key: 'clave-de-prueba-gemini' });
    check('IA: conexión con Gemini y elección de modelo', res.ok && res.data.ready && res.data.model === 'gemini-4-hydrogen' && res.data.models.length === 2, JSON.stringify(res));
    check('IA: la clave viaja en la cabecera de Gemini', last(/v1beta\/models\?/).headers['x-goog-api-key'] === 'clave-de-prueba-gemini');
    const guardado = fs.readFileSync(ia.confFile(), 'utf8');
    check('IA: la clave queda cifrada en disco', !guardado.includes('clave-de-prueba') && JSON.parse(guardado).keys.gemini.length > 40);
    await js('__tiza.aiRefresh()');
    await js('__tiza.aiQuestions({ x: 200, y: 150, w: 700, h: 400 })'); await wait(300);
    let q = await js(`({ texto: (document.querySelector('.aiq .q-text') || {}).textContent, alts: document.querySelectorAll('.aiq .q-alt').length, estado: (document.querySelector('.aiq .q-state span') || {}).textContent })`);
    check('IA: preguntas desde la pantalla (Gemini)', q.texto === '¿Pregunta 1?' && q.alts === 4, JSON.stringify(q));
    let req = last(/generateContent/);
    check('IA: Gemini recibe la imagen recortada y pide JSON', !!req && req.body.contents[0].parts[0].inlineData.mimeType === 'image/jpeg' && req.body.contents[0].parts[0].inlineData.data.length > 3000
      && req.body.generationConfig.responseMimeType === 'application/json' && !!req.body.generationConfig.responseJsonSchema && !!req.body.systemInstruction
      && req.headers['x-goog-api-key'] === 'clave-de-prueba-gemini');
    const ver = await center('.aiq [data-a="reveal"]'); await click(ver.x, ver.y);
    check('IA: mostrar respuesta marca la alternativa correcta', await js(`[...document.querySelectorAll('.aiq .q-alt')].findIndex(b => b.classList.contains('ok'))`) === 1);
    await shot('5-preguntas-ia.png');
    await js(`document.querySelectorAll('.widget [data-close]').forEach(b => b.click())`);

    const antesLimpio = await state();
    await js('__tiza.aiClean()'); await wait(200);
    const limpio2 = await js(`(() => { const o = __tiza.S.screen.objs; const t = o.find(x => x.type === 'text' && x.text === 'Hola clase'); return { pens: o.filter(x => x.type === 'pen').length, texto: !!t, fs: t ? t.fs : 0, n: o.length }; })()`);
    check('IA: pasar en limpio reemplaza la letra por texto', antesLimpio.tipos.includes('pen') && limpio2.pens === 0 && limpio2.texto && limpio2.fs >= 14, JSON.stringify(limpio2));
    await js('__tiza.undo()'); await wait(80);
    check('IA: Ctrl+Z devuelve la letra original', (await state()).tipos.includes('pen'));

    await js('__tiza.aiNotes()'); await wait(500);
    const pdfIa = fs.readdirSync(path.join(outDir, 'capturas')).filter((n) => /^apuntes-clase-ia-.*\.pdf$/.test(n));
    req = last(/generateContent/);
    check('IA: apuntes inteligentes en PDF', pdfIa.length === 1 && fs.statSync(path.join(outDir, 'capturas', pdfIa[0])).size > 30000
      && req.body.contents[0].parts.filter((p) => p.inlineData).length === 2, pdfIa.join());
    if (pdfIa.length) fs.copyFileSync(path.join(outDir, 'capturas', pdfIa[0]), path.join(outDir, 'apuntes-ia-de-prueba.pdf'));

    res = await aiop('connect', { provider: 'claude', key: 'clave-de-prueba-claude' });
    check('IA: conexión con Claude y modelo por defecto', res.ok && res.data.ready && res.data.model === 'claude-opus-5-5', JSON.stringify(res));
    req = last(/^\/v1\/models/);
    check('IA: cabeceras del SDK de Anthropic', !!req && (req.headers['x-api-key'] === 'clave-de-prueba-claude' || req.headers.authorization === 'Bearer clave-de-prueba-claude') && !!req.headers['anthropic-version'], req ? req.url + ' ' + Object.keys(req.headers).join(',') : 'sin solicitud a /v1/models; vistas: ' + mock.seen.map((x) => x.url).join(' '));
    await js('__tiza.aiRefresh()');
    await js('__tiza.aiQuestions({ x: 200, y: 150, w: 700, h: 400 })'); await wait(300);
    q = await js(`({ texto: (document.querySelector('.aiq .q-text') || {}).textContent, alts: document.querySelectorAll('.aiq .q-alt').length, estado: (document.querySelector('.aiq .q-state span') || {}).textContent })`);
    check('IA: preguntas desde la pantalla (Claude)', q.texto === '¿Pregunta 1?' && q.alts === 4, JSON.stringify(q));
    req = last(/^\/v1\/messages/);
    check('IA: Claude recibe imagen, esquema y respaldo', !!req && req.body.model === 'claude-opus-5-5' && req.body.messages[0].content[0].type === 'image'
      && req.body.messages[0].content[0].source.data.length > 3000 && req.body.output_config.format.type === 'json_schema' && req.body.fallbacks === 'default'
      && /server-side-fallback/.test(req.headers['anthropic-beta'] || ''), req ? JSON.stringify({ url: req.url, beta: req.headers['anthropic-beta'], keys: Object.keys(req.body) }) : 'sin solicitud');
    await aiop('forget', { provider: 'claude' });
    res = await aiop('forget', { provider: 'gemini' });
    check('IA: olvidar la clave la elimina del computador', res.ok && !res.data.ready && Object.keys(JSON.parse(fs.readFileSync(ia.confFile(), 'utf8')).keys).length === 0);
    await js(`__tiza.aiRefresh().then(() => document.querySelectorAll('.widget [data-close]').forEach(b => b.click()))`);
    mock.close();
    } else {
      check('Edición para la tienda: no aparece el botón de IA', await js(`!document.querySelector('[data-act="ai"]')`));
    }

    await js(`__tiza.openWidget('help')`); await wait(400);
    const acerca = await js(`(document.querySelector('.help .autor') || {}).textContent || ''`);
    check('La ayuda menciona la IA solo si la edición la trae', /Asistente de IA/.test(await js(`document.querySelector('.help').textContent`)) === !!ia);
    check('La ayuda muestra la autoría', /Cristian Sepúlveda-Irribarra/.test(acerca), acerca);
    await js(`document.querySelectorAll('.widget [data-close]').forEach(b => b.click())`);

    // 7. Composición real sobre el escritorio (solo se guarda una miniatura).
    const real = await grabDisplay();
    fs.writeFileSync(path.join(outDir, '5-pantalla-real.png'), real.resize({ width: 960 }).toPNG());
    fs.rmSync(path.join(outDir, 'capturas'), { recursive: true, force: true });

    fs.writeFileSync(path.join(outDir, 'informe.json'), JSON.stringify({
      pantalla: size, aprobadas: checks.filter((c) => c.ok).length, total: checks.length,
      fallidas: checks.filter((c) => !c.ok), errores, atajosOcupados: shortcutState.filter((s) => !s.ok).map((s) => s.accel), checks,
    }, null, 2));
  } catch (err) {
    fs.writeFileSync(path.join(outDir, 'informe.json'), JSON.stringify({ fallo: String((err && err.stack) || err), checks, errores }, null, 2));
  }
  app.quit();
};
