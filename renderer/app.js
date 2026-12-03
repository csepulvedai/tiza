/* Tiza — interfaz: motor de dibujo, zoom, foco, pizarra y herramientas de aula. */
(() => {
  'use strict';
  const api = window.tiza;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  const ink = $('#ink'), fx = $('#fx');
  const ictx = ink.getContext('2d'), fctx = fx.getContext('2d');
  let W = innerWidth, H = innerHeight, DPR = devicePixelRatio || 1;

  const COLORS = ['#ff3b30', '#ff9f0a', '#ffd60a', '#30d158', '#0a84ff', '#bf5af2', '#ffffff', '#15171b'];
  const SIZES = [2, 4, 7, 12];
  const BOARDS = {
    white: { bg: '#fcfcfa', line: null, name: 'Blanca' },
    black: { bg: '#15171b', line: null, name: 'Negra' },
    green: { bg: '#1f3f35', line: null, name: 'Verde' },
    grid: { bg: '#fcfcfa', line: 'rgba(40,90,160,.18)', name: 'Cuadriculada', step: 32, both: true },
    lines: { bg: '#fcfcfa', line: 'rgba(40,90,160,.22)', name: 'Pautada', step: 44, both: false },
  };
  const DRAW_TOOLS = ['pen', 'hl', 'arrow', 'line', 'rect', 'ellipse', 'frame', 'text', 'step', 'eraser', 'laser'];
  const SHAPES = ['line', 'rect', 'ellipse', 'frame'];

  const mkLayer = () => ({ objs: [], undo: [], redo: [] });
  const S = {
    tool: 'cursor', lastDraw: 'pen', shape: 'rect', color: COLORS[0], size: 4, clean: 'smart', fadeSecs: 5, watching: false, eraseAll: false, selecting: null,
    surface: 'screen', screen: mkLayer(), pages: [mkLayer()], page: 0, boardStyle: 'white',
    view: { s: 1, x: 0, y: 0 }, target: null, frozen: null, zoom: null, busy: false,
    lensR: 180, lensM: 2.5, spotlight: false, spotR: 170, halo: false, curtain: false, curtainY: 0.3,
    cur: { x: -999, y: -999 }, eph: [], laser: [], drawing: null, erasing: false, lasering: false,
    passthrough: true, captured: false, hoverSolid: false, dragging: false, textAt: null,
    names: '', noRepeat: true, picked: [], tbPos: null, tbMini: false,
  };
  const layer = () => (S.surface === 'board' ? S.pages[S.page] : S.screen);
  let inkDirty = true, fxDirty = true;
  const dirty = () => { inkDirty = true; fxDirty = true; };

  /* ---------- iconos ---------- */
  const I = {
    cursor: '<path d="M5 3l14 7-6 2-2 6z"/>',
    pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/>',
    hl: '<path d="M14 3l6 6-8 8H6v-6z"/><path d="M4 21h16"/>',
    arrow: '<path d="M5 19L19 5"/><path d="M10 5h9v9"/>',
    shapes: '<rect x="3" y="12" width="9" height="9" rx="1"/><circle cx="16" cy="8" r="5"/>',
    line: '<path d="M5 19L19 5"/>',
    rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
    ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
    frame: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
    text: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>',
    step: '<circle cx="12" cy="12" r="9"/><path d="M10.5 9.5l2-1.5v8"/>',
    eraser: '<path d="M8 20l-5-5L14 4l7 7-9 9z"/><path d="M9 9l7 7M8 20h13"/>',
    laser: '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2 2M16.4 16.4l2 2M18.4 5.6l-2 2M7.6 16.4l-2 2"/>',
    zoom: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M11 8v6M8 11h6"/>',
    lens: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/><path d="M8 11a3 3 0 013-3"/>',
    spot: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
    curtain: '<path d="M4 5h16M4 9h16"/><rect x="4" y="13" width="16" height="7" rx="1" fill="currentColor"/>',
    board: '<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M8 21l4-5 4 5"/>',
    halo: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/><path d="M9.5 8l6 3-2.6.9-1 2.6z" fill="currentColor"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16v4M17 18h4"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    dots: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>',
    qr: '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><path d="M14 14h3v3h-3zM20 17v3h-3"/>',
    mega: '<path d="M4 10v4h3l6 4V6l-6 4z"/><path d="M17 9a4 4 0 010 6"/>',
    pdf: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
    keys: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 14h10M7 10.5h.01M11 10.5h.01M15 10.5h.01"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 6.2A9 9 0 0121 12a13 13 0 01-2.2 2.9M6.5 6.6C4 8.2 3 12 3 12s3 6 9 6c1.4 0 2.7-.3 3.8-.8"/>',
    power: '<path d="M12 3v9M6.3 6.3a8 8 0 1011.4 0"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    min: '<path d="M6 12h12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.8.6-1.5 1-1.5 2M12 17h.01"/>',
    plug: '<path d="M9 3v5M15 3v5M7 8h10v4a5 5 0 01-10 0zM12 17v4"/>',
    prev: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
  };
  const ico = (n) => `<svg class="ico" viewBox="0 0 24 24">${I[n]}</svg>`;

  /* ---------- utilidades de color y geometría ---------- */
  function contrast(hex) {
    const n = parseInt(hex.slice(1), 16);
    const l = (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
    return l > 0.6 ? '#15171b' : '#ffffff';
  }
  const toWorld = (x, y) => ({ x: (x - S.view.x) / S.view.s, y: (y - S.view.y) / S.view.s });
  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    const t = l2 ? clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  const norm = (o) => ({ x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) });

  /* ---------- dibujo de objetos ---------- */
  function drawStroke(c, o) {
    const p = o.pts;
    if (p.length === 1) { c.beginPath(); c.arc(p[0][0], p[0][1], o.size / 2, 0, Math.PI * 2); c.fill(); return; }
    if (o.pr) {
      for (let i = 1; i < p.length; i++) {
        c.lineWidth = o.size * (0.35 + 1.3 * ((p[i][2] + p[i - 1][2]) / 2));
        c.beginPath(); c.moveTo(p[i - 1][0], p[i - 1][1]); c.lineTo(p[i][0], p[i][1]); c.stroke();
      }
      return;
    }
    c.beginPath(); c.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) {
      c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    }
    c.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    c.stroke();
  }
  function drawArrow(c, o) {
    const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
    const head = Math.min(len * 0.55, 9 * (o.size / 4) + o.size * 3.2);
    const bx = o.x2 - Math.cos(ang) * head * 0.82, by = o.y2 - Math.sin(ang) * head * 0.82;
    c.beginPath(); c.moveTo(o.x1, o.y1); c.lineTo(bx, by); c.stroke();
    const px = Math.cos(ang + Math.PI / 2) * head * 0.48, py = Math.sin(ang + Math.PI / 2) * head * 0.48;
    const ex = o.x2 - Math.cos(ang) * head, ey = o.y2 - Math.sin(ang) * head;
    c.beginPath(); c.moveTo(o.x2, o.y2); c.lineTo(ex + px, ey + py); c.lineTo(ex - px, ey - py); c.closePath(); c.fill();
  }
  function drawObj(c, o, a = 1) {
    c.save();
    c.globalAlpha = a; c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = o.color; c.fillStyle = o.color; c.lineWidth = o.size;
    switch (o.type) {
      case 'pen': drawStroke(c, o); break;
      case 'hl': c.globalAlpha = a * 0.4; c.lineCap = 'butt'; drawStroke(c, { ...o, pr: false }); break;
      case 'line': c.beginPath(); c.moveTo(o.x1, o.y1); c.lineTo(o.x2, o.y2); c.stroke(); break;
      case 'arrow': drawArrow(c, o); break;
      case 'rect': {
        const r = norm(o);
        if (o.fill) { c.save(); c.globalAlpha = a * 0.2; c.fillRect(r.x, r.y, r.w, r.h); c.restore(); }
        c.strokeRect(r.x, r.y, r.w, r.h); break;
      }
      case 'ellipse': {
        const r = norm(o);
        c.beginPath(); c.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
        if (o.fill) { c.save(); c.globalAlpha = a * 0.2; c.fill(); c.restore(); }
        c.stroke(); break;
      }
      case 'text': {
        c.font = `600 ${o.fs}px "Segoe UI", system-ui, sans-serif`; c.textBaseline = 'top';
        c.strokeStyle = contrast(o.color); c.lineWidth = Math.max(2, o.fs / 10);
        o.text.split('\n').forEach((ln, i) => {
          const y = o.y + i * o.fs * 1.25 + o.fs * 0.1;
          c.globalAlpha = a * 0.6; c.strokeText(ln, o.x, y);
          c.globalAlpha = a; c.fillText(ln, o.x, y);
        });
        break;
      }
      case 'step': {
        c.beginPath(); c.arc(o.x, o.y, o.r, 0, Math.PI * 2); c.fill();
        c.lineWidth = Math.max(1.5, o.r * 0.12); c.strokeStyle = contrast(o.color); c.stroke();
        c.fillStyle = contrast(o.color); c.font = `700 ${o.r * 1.15}px "Segoe UI", system-ui, sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(o.n), o.x, o.y + o.r * 0.06);
        break;
      }
    }
    c.restore();
  }

  /* Pinta la escena completa con una transformación dada: pantalla = mundo * s + (x, y). */
  function paintScene(c, s, x, y, now) {
    const L = layer();
    if (S.surface === 'board') {
      const b = BOARDS[S.boardStyle];
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
      c.fillStyle = b.bg; c.fillRect(0, 0, W, H);
      if (b.line) {
        c.setTransform(DPR * s, 0, 0, DPR * s, DPR * x, DPR * y);
        c.strokeStyle = b.line; c.lineWidth = 1 / s; c.beginPath();
        const x0 = -x / s, y0 = -y / s, x1 = (W - x) / s, y1 = (H - y) / s;
        for (let gy = Math.ceil(y0 / b.step) * b.step; gy < y1; gy += b.step) { c.moveTo(x0, gy); c.lineTo(x1, gy); }
        if (b.both) for (let gx = Math.ceil(x0 / b.step) * b.step; gx < x1; gx += b.step) { c.moveTo(gx, y0); c.lineTo(gx, y1); }
        c.stroke();
      }
    }
    c.setTransform(DPR * s, 0, 0, DPR * s, DPR * x, DPR * y);
    if (S.frozen && S.surface === 'screen') c.drawImage(S.frozen, 0, 0, W, H);
    const frames = L.objs.filter((o) => o.type === 'frame');
    if (S.drawing && S.drawing.type === 'frame') frames.push(S.drawing);
    if (frames.length) {
      c.save();
      c.fillStyle = 'rgba(8,9,12,.66)'; c.beginPath(); c.rect(-W, -H, W * 3, H * 3);
      for (const f of frames) { const r = norm(f); c.rect(r.x, r.y, r.w, r.h); }
      c.fill('evenodd');
      c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2 / s;
      for (const f of frames) { const r = norm(f); c.strokeRect(r.x, r.y, r.w, r.h); }
      c.restore();
    }
    for (const o of L.objs) if (o.type !== 'frame') drawObj(c, o);
    for (const e of S.eph) drawObj(c, e.o, clamp((e.until - now) / 700, 0, 1));
    if (S.drawing && S.drawing.type !== 'frame') drawObj(c, S.drawing);
  }

  function renderInk(now) {
    ictx.setTransform(1, 0, 0, 1, 0, 0);
    ictx.clearRect(0, 0, ink.width, ink.height);
    paintScene(ictx, S.view.s, S.view.x, S.view.y, now);
  }

  function renderFx(now) {
    const c = fctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, fx.width, fx.height);
    const { x, y } = S.cur;
    if (S.zoom === 'lens') {
      c.save();
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
      c.beginPath(); c.arc(x, y, S.lensR, 0, Math.PI * 2); c.clip();
      c.clearRect(0, 0, W, H);
      paintScene(c, S.lensM, x - S.lensM * x, y - S.lensM * y, now);
      c.restore();
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
      c.lineWidth = 4; c.strokeStyle = '#ffd166'; c.beginPath(); c.arc(x, y, S.lensR, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 1.5; c.strokeStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(x, y, S.lensR + 3, 0, Math.PI * 2); c.stroke();
    }
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (S.spotlight) {
      c.fillStyle = 'rgba(6,7,10,.74)'; c.fillRect(0, 0, W, H);
      const g = c.createRadialGradient(x, y, S.spotR * 0.82, x, y, S.spotR);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = g; c.beginPath(); c.arc(x, y, S.spotR, 0, Math.PI * 2); c.fill();
      c.globalCompositeOperation = 'source-over';
    }
    if (S.halo && !S.lasering) {
      c.fillStyle = 'rgba(255,214,10,.32)'; c.strokeStyle = 'rgba(255,190,0,.85)'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 26, 0, Math.PI * 2); c.fill(); c.stroke();
    }
    if (S.laser.length) {
      S.laser = S.laser.filter((p) => now - p.t < 900);
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (let i = 1; i < S.laser.length; i++) {
        const a = S.laser[i - 1], b = S.laser[i];
        if (b.brk) continue;
        const k = 1 - (now - b.t) / 900;
        c.strokeStyle = `rgba(255,45,60,${0.85 * k})`; c.lineWidth = 2 + 7 * k;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
    }
    if (S.tool === 'laser' && S.captured) {
      const g = c.createRadialGradient(x, y, 0, x, y, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,60,70,1)'); g.addColorStop(1, 'rgba(255,45,60,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 16, 0, Math.PI * 2); c.fill();
    }
  }

  function frame(now) {
    if (S.target) {
      const v = S.view, t = S.target, k = 0.24;
      v.s += (t.s - v.s) * k; v.x += (t.x - v.x) * k; v.y += (t.y - v.y) * k;
      if (Math.abs(t.s - v.s) < 0.002 && Math.abs(t.x - v.x) < 0.4 && Math.abs(t.y - v.y) < 0.4) {
        v.s = t.s; v.x = t.x; v.y = t.y; S.target = null;
        if (t.then) t.then();
      }
      dirty();
    }
    if (S.eph.length) { S.eph = S.eph.filter((e) => e.until > now); inkDirty = true; if (S.zoom === 'lens') fxDirty = true; }
    if (S.laser.length) fxDirty = true;
    if (inkDirty) { renderInk(now); inkDirty = false; }
    if (fxDirty) { renderFx(now); fxDirty = false; }
    requestAnimationFrame(frame);
  }

  function resize() {
    W = innerWidth; H = innerHeight; DPR = devicePixelRatio || 1;
    for (const cv of [ink, fx]) { cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); }
    placeToolbar(); dirty();
  }

  /* ---------- historial ---------- */
  function commit(objs) {
    const L = layer();
    L.undo.push(L.objs); if (L.undo.length > 150) L.undo.shift();
    L.redo = []; L.objs = objs; dirty(); syncWatch(true);
  }
  const add = (o) => commit([...layer().objs, o]);
  /* Según el modo de limpieza, lo nuevo queda fijo o se desvanece solo. */
  function put(o) {
    if (S.clean === 'timed' && o.type !== 'frame') { S.eph.push({ o, until: performance.now() + S.fadeSecs * 1000 + 700 }); dirty(); }
    else add(o);
  }
  function undo() { const L = layer(); if (!L.undo.length) return; L.redo.push(L.objs); L.objs = L.undo.pop(); dirty(); syncWatch(true); }
  function redo() { const L = layer(); if (!L.redo.length) return; L.undo.push(L.objs); L.objs = L.redo.pop(); dirty(); syncWatch(true); }
  function clearAll() {
    S.eph = []; S.laser = [];
    if (layer().objs.length) { commit([]); toast('Anotaciones borradas · Ctrl+Z para recuperarlas'); }
    dirty();
  }

  /* ---------- entrada: ratón, lápiz y táctil ---------- */
  function hit(o, p, tol) {
    switch (o.type) {
      case 'pen': case 'hl': {
        const t = tol + o.size / 2, q = o.pts;
        if (q.length === 1) return Math.hypot(p.x - q[0][0], p.y - q[0][1]) < t;
        for (let i = 1; i < q.length; i++) if (distSeg(p.x, p.y, q[i - 1][0], q[i - 1][1], q[i][0], q[i][1]) < t) return true;
        return false;
      }
      case 'line': case 'arrow': return distSeg(p.x, p.y, o.x1, o.y1, o.x2, o.y2) < tol + o.size / 2;
      case 'frame': { const r = norm(o); return p.x > r.x - tol && p.x < r.x + r.w + tol && p.y > r.y - tol && p.y < r.y + r.h + tol && !(p.x > r.x + tol * 2 && p.x < r.x + r.w - tol * 2 && p.y > r.y + tol * 2 && p.y < r.y + r.h - tol * 2); }
      case 'rect': {
        const r = norm(o), t = tol + o.size / 2;
        const inside = p.x > r.x - t && p.x < r.x + r.w + t && p.y > r.y - t && p.y < r.y + r.h + t;
        if (o.fill) return inside;
        return inside && !(p.x > r.x + t && p.x < r.x + r.w - t && p.y > r.y + t && p.y < r.y + r.h - t);
      }
      case 'ellipse': {
        const r = norm(o), rx = Math.max(1, r.w / 2), ry = Math.max(1, r.h / 2);
        const d = Math.hypot((p.x - r.x - rx) / rx, (p.y - r.y - ry) / ry);
        if (o.fill) return d < 1.05;
        return Math.abs(d - 1) * Math.min(rx, ry) < tol + o.size / 2;
      }
      case 'text': return p.x > o.x - tol && p.x < o.x + o.w + tol && p.y > o.y - tol && p.y < o.y + o.h + tol;
      case 'step': return Math.hypot(p.x - o.x, p.y - o.y) < o.r + tol;
    }
    return false;
  }
  function eraseAt(p) {
    const tol = 9 / S.view.s, L = layer();
    const keep = L.objs.filter((o) => !hit(o, p, tol));
    if (keep.length !== L.objs.length) commit(keep);
    const n = S.eph.length; S.eph = S.eph.filter((e) => !hit(e.o, p, tol)); if (n !== S.eph.length) dirty();
  }

  ink.addEventListener('pointerdown', (e) => {
    closePops(); commitText();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (e.button !== 0) return;
    if (S.tool === 'cursor') { syncInput(); return; }
    const p = toWorld(e.clientX, e.clientY), k = 1 / S.view.s;
    const base = { color: S.color, size: S.size * k };
    const t = S.tool;
    if (t === 'text') { e.preventDefault(); startText(e.clientX, e.clientY); return; }
    if (t === 'step') {
      const n = layer().objs.filter((o) => o.type === 'step').length + S.eph.filter((x) => x.o.type === 'step').length + 1;
      put({ type: 'step', color: S.color, x: p.x, y: p.y, r: (13 + S.size * 1.5) * k, n });
      return;
    }
    ink.setPointerCapture(e.pointerId);
    if (t === 'eraser') { S.erasing = true; eraseAt(p); return; }
    if (t === 'laser') { S.lasering = true; S.laser.push({ x: e.clientX, y: e.clientY, t: performance.now(), brk: true }); return; }
    if (t === 'pen') S.drawing = { type: 'pen', ...base, pts: [[p.x, p.y, e.pressure || 0.5]], pr: e.pointerType === 'pen' };
    else if (t === 'hl') S.drawing = { type: 'hl', color: S.color, size: (S.size * 3.5 + 12) * k, pts: [[p.x, p.y, 0.5]] };
    else S.drawing = { type: t, ...base, x1: p.x, y1: p.y, x2: p.x, y2: p.y, fill: e.altKey };
    dirty();
  });

  ink.addEventListener('pointermove', (e) => {
    setCursor(e.clientX, e.clientY);
    if (S.zoom === 'full' && S.tool === 'cursor' && !S.busy) panToCursor();
    const p = toWorld(e.clientX, e.clientY);
    if (S.erasing) return eraseAt(p);
    if (S.lasering) { S.laser.push({ x: e.clientX, y: e.clientY, t: performance.now() }); fxDirty = true; return; }
    const d = S.drawing;
    if (!d) return;
    if (d.pts) {
      if (e.shiftKey) { d.pts = [d.pts[0], [p.x, p.y, 0.5]]; d.pr = false; }
      else {
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const ev of (evs.length ? evs : [e])) {
          const q = toWorld(ev.clientX, ev.clientY), last = d.pts[d.pts.length - 1];
          if (Math.hypot(q.x - last[0], q.y - last[1]) > 0.8 / S.view.s) d.pts.push([q.x, q.y, ev.pressure || 0.5]);
        }
      }
    } else {
      let x2 = p.x, y2 = p.y;
      if (e.shiftKey) {
        const dx = x2 - d.x1, dy = y2 - d.y1;
        if (d.type === 'line' || d.type === 'arrow') {
          const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12), l = Math.hypot(dx, dy);
          x2 = d.x1 + Math.cos(a) * l; y2 = d.y1 + Math.sin(a) * l;
        } else { const m = Math.max(Math.abs(dx), Math.abs(dy)); x2 = d.x1 + Math.sign(dx || 1) * m; y2 = d.y1 + Math.sign(dy || 1) * m; }
      }
      d.x2 = x2; d.y2 = y2; d.fill = e.altKey;
    }
    dirty();
  });

  function endStroke() {
    S.erasing = false;
    if (S.lasering) { S.lasering = false; fxDirty = true; }
    const d = S.drawing; S.drawing = null;
    if (!d) return;
    const tiny = !d.pts && Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < 4 / S.view.s;
    if (!tiny) {
      put(d);
    }
    dirty();
  }
  ink.addEventListener('pointerup', endStroke);
  ink.addEventListener('pointercancel', endStroke);

  addEventListener('wheel', (e) => {
    if (e.target.closest && e.target.closest('.widget, .pop')) return;
    const up = e.deltaY < 0;
    if (S.zoom === 'full') {
      const t = S.target || S.view, s = clamp(t.s * (up ? 1.18 : 1 / 1.18), 1, 10);
      let x, y;
      if (S.tool === 'cursor') { x = -S.cur.x * (s - 1); y = -S.cur.y * (s - 1); }
      else { const w = toWorld(S.cur.x, S.cur.y); x = S.cur.x - w.x * s; y = S.cur.y - w.y * s; }
      S.target = { s, x: clamp(x, -(s - 1) * W, 0), y: clamp(y, -(s - 1) * H, 0) };
    } else if (S.zoom === 'lens') {
      if (e.shiftKey) S.lensR = clamp(S.lensR + (up ? 20 : -20), 80, 420);
      else S.lensM = clamp(S.lensM + (up ? 0.25 : -0.25), 1.5, 6);
      fxDirty = true;
    } else if (S.spotlight) { S.spotR = clamp(S.spotR + (up ? 20 : -20), 60, 600); fxDirty = true; }
  }, { passive: true });

  /* ---------- texto ---------- */
  const textEdit = $('#textEdit');
  function startText(cx, cy) {
    const fs = (16 + S.size * 3.5);
    S.textAt = { ...toWorld(cx, cy), fs: fs / S.view.s };
    Object.assign(textEdit.style, { left: cx + 'px', top: (cy - fs * 0.6) + 'px', fontSize: fs + 'px', color: S.color, borderBottomColor: S.color });
    S.textAt.y -= (fs * 0.6) / S.view.s;
    textEdit.textContent = ''; textEdit.hidden = false;
    setTimeout(() => textEdit.focus(), 0);
    syncInput();
  }
  function commitText() {
    if (!S.textAt) return;
    const text = textEdit.innerText.replace(/\n+$/, '');
    const t = S.textAt; S.textAt = null; textEdit.hidden = true; textEdit.blur();
    if (text.trim()) {
      ictx.save(); ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.font = `600 ${t.fs}px "Segoe UI", system-ui, sans-serif`;
      const lines = text.split('\n');
      const w = Math.max(...lines.map((l) => ictx.measureText(l).width)); ictx.restore();
      put({ type: 'text', color: S.color, x: t.x, y: t.y, fs: t.fs, text, w, h: lines.length * t.fs * 1.25 });
    }
    syncInput();
  }
  textEdit.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); commitText(); }
  });

  /* ---------- modos: cursor, dibujo y paso de clics ---------- */
  const inputFocused = () => { const a = document.activeElement; return !!a && a !== textEdit && (a.matches('input, textarea') || a.isContentEditable); };
  const wantCapture = () => S.tool !== 'cursor' || !!S.zoom || S.surface === 'board' || !!S.textAt || S.busy || !!S.selecting;
  function syncInput() {
    const under = document.elementFromPoint(S.cur.x, S.cur.y);
    S.hoverSolid = !!(under && under.closest('[data-solid]'));
    const cap = wantCapture();
    const pt = !(cap || S.hoverSolid || S.dragging || inputFocused());
    if (pt !== S.passthrough) { S.passthrough = pt; api.setPassthrough(pt); }
    if (cap !== S.captured) { S.captured = cap; api.focus(cap); fxDirty = true; }
    else if (pt && !cap && document.hasFocus() && !inputFocused()) api.focus(false);
    document.body.dataset.mode = cap ? 'draw' : 'cursor';
    document.body.dataset.tool = S.tool;
    document.body.dataset.zoom = S.zoom || '';
    syncWatch();
  }
  /* Limpieza inteligente: mientras hay anotaciones y se usa el computador con normalidad,
     el proceso principal vigila la pantalla y avisa si su contenido cambió. */
  function syncWatch(rebase) {
    const want = S.clean === 'smart' && S.surface === 'screen' && S.screen.objs.length > 0 && !wantCapture()
      && !S.spotlight && !S.curtain && !S.dragging && !S.shooting && !openId;
    if (want !== S.watching || (want && rebase)) { S.watching = want; api.watch(want); }
  }
  api.onScreenChanged(() => {
    S.watching = false;
    if (S.clean !== 'smart' || S.surface !== 'screen' || wantCapture() || !S.screen.objs.length) return;
    S.screen.undo.push(S.screen.objs); S.screen.redo = []; S.screen.objs = []; dirty();
    toast('Cambió la pantalla: anotaciones borradas');
  });
  function setCursor(x, y) {
    if (x === S.cur.x && y === S.cur.y) return;
    S.cur.x = x; S.cur.y = y;
    if (S.spotlight || S.halo || S.zoom === 'lens' || S.tool === 'laser') fxDirty = true;
  }
  api.onCursor((p) => {
    setCursor(p.x, p.y);
    const under = document.elementFromPoint(p.x, p.y);
    if (!!(under && under.closest('[data-solid]')) !== S.hoverSolid) syncInput();
  });

  function setTool(t) {
    commitText();
    if (t === 'shape') t = S.shape;
    if (SHAPES.includes(t)) S.shape = t;
    S.tool = t;
    if (DRAW_TOOLS.includes(t)) S.lastDraw = t;
    refreshToolbar(); syncInput(); save();
  }
  const toggleDraw = () => setTool(S.tool === 'cursor' ? S.lastDraw : 'cursor');

  /* ---------- zoom y lupa ---------- */
  async function freeze() {
    document.body.classList.add('hide-all');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 70))));
    try {
      const b64 = await api.captureScreen();
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/jpeg;base64,' + b64; });
      S.frozen = img;
    } finally { document.body.classList.remove('hide-all'); }
  }
  function panToCursor() {
    const s = (S.target || S.view).s;
    S.target = { s, x: -S.cur.x * (s - 1), y: -S.cur.y * (s - 1) };
  }
  async function toggleZoom(kind) {
    if (S.busy) return;
    closePops(); commitText();
    const was = S.zoom;
    if (was) {
      if (was === 'lens') { S.zoom = null; S.frozen = null; }
      else {
        S.target = { s: 1, x: 0, y: 0, then: () => { S.frozen = null; S.zoom = null; refreshToolbar(); syncInput(); dirty(); } };
        if (kind !== was) S.target.then = () => { S.zoom = null; S.frozen = null; toggleZoom(kind); };
      }
      refreshToolbar(); syncInput(); dirty();
      if (was === kind || was === 'full') return;
    }
    S.busy = true; syncWatch();
    try {
      if (S.surface === 'screen') await freeze();
      S.zoom = kind;
      if (kind === 'full') S.target = { s: 2, x: -S.cur.x, y: -S.cur.y };
    } catch (err) { console.error(err); toast('No se pudo capturar la pantalla para el zoom'); }
    S.busy = false;
    refreshToolbar(); syncInput(); dirty();
  }

  /* ---------- pizarra ---------- */
  function toggleBoard(force) {
    const on = force !== undefined ? force : S.surface !== 'board';
    commitText();
    if (S.zoom) { S.zoom = null; S.frozen = null; S.target = null; S.view = { s: 1, x: 0, y: 0 }; }
    S.surface = on ? 'board' : 'screen';
    if (on) {
      const dark = S.boardStyle === 'black' || S.boardStyle === 'green';
      if (dark && S.color === COLORS[7]) S.color = COLORS[6];
      if (!dark && S.color === COLORS[6]) S.color = COLORS[7];
      if (S.tool === 'cursor') S.tool = S.lastDraw;
    }
    refreshToolbar(); refreshPager(); syncInput(); dirty();
  }
  function setBoardStyle(k) { S.boardStyle = k; save(); toggleBoard(true); }
  function gotoPage(i) {
    if (i >= S.pages.length) S.pages.push(mkLayer());
    S.page = clamp(i, 0, S.pages.length - 1); refreshPager(); dirty();
  }
  const pager = $('#pager');
  function refreshPager() {
    pager.hidden = S.surface !== 'board';
    pager.innerHTML = `<button data-p="prev" title="Página anterior">${ico('prev')}</button><span>Página ${S.page + 1} de ${S.pages.length}</span><button data-p="next" title="Página siguiente">${ico('next')}</button><button data-p="add" title="Nueva página">${ico('plus')}</button><button data-p="exit" title="Volver a la pantalla">${ico('close')}</button>`;
  }
  pager.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.p;
    if (a === 'prev') gotoPage(S.page - 1);
    else if (a === 'next') gotoPage(Math.min(S.page + 1, S.pages.length - 1));
    else if (a === 'add') { S.pages.splice(S.page + 1, 0, mkLayer()); gotoPage(S.page + 1); }
    else if (a === 'exit') toggleBoard(false);
  });

  /* ---------- foco, halo y cortina ---------- */
  function toggle(key) { S[key] = !S[key]; refreshToolbar(); dirty(); if (key === 'curtain') refreshCurtain(); syncWatch(true); }
  const curtain = $('#curtain');
  function refreshCurtain() { curtain.hidden = !S.curtain; curtain.style.top = (S.curtainY * 100) + '%'; }
  $('#curtainHandle').addEventListener('pointerdown', (e) => {
    e.target.setPointerCapture(e.pointerId); S.dragging = true;
    const move = (ev) => { S.curtainY = clamp(ev.clientY / H, 0.03, 0.97); refreshCurtain(); };
    const up = () => { S.dragging = false; e.target.removeEventListener('pointermove', move); syncInput(); };
    e.target.addEventListener('pointermove', move);
    e.target.addEventListener('pointerup', up, { once: true });
  });

  /* ---------- capturas y apuntes ---------- */
  async function capture() {
    if (S.busy || S.shooting) return;
    S.shooting = true; closePops(); commitText(); syncWatch();
    document.body.classList.add('capturing');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 70))));
    try {
      const r = await api.captureSave();
      document.body.classList.remove('capturing');
      const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
      toast(`Captura guardada y copiada · ${r.count} en esta clase`);
    } catch (err) {
      document.body.classList.remove('capturing');
      console.error(err); toast('No se pudo guardar la captura');
    }
    setTimeout(() => { S.shooting = false; syncWatch(true); }, 500);
  }
  async function exportPdf() {
    closePops();
    toast('Preparando el PDF con los apuntes…');
    const r = await api.exportPdf();
    if (r.ok) toast(`PDF listo con ${r.count} captura${r.count === 1 ? '' : 's'}`);
    else toast('Todavía no hay capturas en esta clase (usa el botón de cámara)');
  }

  /* ---------- avisos ---------- */
  let toastT;
  function toast(msg, ms = 2600) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
  }

  /* ---------- barra de herramientas ---------- */
  const toolbar = $('#toolbar');
  const TB = [
    ['cursor', 'cursor', 'Cursor: usar el computador (V)'], ['pen', 'pen', 'Lápiz (P)'],
    ['hl', 'hl', 'Resaltador (R)'], ['arrow', 'arrow', 'Flecha (F)'],
    ['shape', 'shapes', 'Formas y encuadre'], ['text', 'text', 'Texto (T)'],
    ['step', 'step', 'Números de pasos (N)'], ['eraser', 'eraser', 'Borrador y borrar todo (B)'],
    ['laser', 'laser', 'Puntero láser (X)'], ['style', null, 'Color y grosor'],
    '-',
    ['zoom', 'zoom', 'Zoom (Ctrl+Alt+Z)'], ['lens', 'lens', 'Lupa (Ctrl+Alt+L)'],
    ['spotlight', 'spot', 'Foco · la rueda cambia el tamaño'], ['curtain', 'curtain', 'Cortina para revelar'],
    ['board', 'board', 'Pizarra'], ['halo', 'halo', 'Destacar el cursor'],
    '-',
    ['undo', 'undo', 'Deshacer (Ctrl+Z)'], ['redo', 'redo', 'Rehacer (Ctrl+Y)'],
    ['clear', 'trash', 'Borrar todo (Supr)'], ['capture', 'camera', 'Captura para los apuntes'],
    ['widgets', 'grid', 'Herramientas de aula'], ['ai', 'spark', 'Asistente de IA'],
  ];
  function buildToolbar() {
    toolbar.innerHTML = `<div class="tb-head"><i class="dot"></i><span>Tiza</span><button data-act="menu" title="Más opciones">${ico('dots')}</button><button data-act="mini" title="Contraer o expandir">${ico('min')}</button></div>
      <div class="tb-grid">${TB.filter((b) => b[0] !== 'ai' || AI.on).map((b) => b === '-' ? '<i class="tb-sep"></i>'
        : `<button class="tb-btn${b[0] === 'style' ? ' swatch-btn' : ''}" data-act="${b[0]}" data-tip="${b[2]}">${b[1] ? ico(b[1]) : '<i></i>'}</button>`).join('')}</div>`;
  }
  function refreshToolbar() {
    for (const b of $$('.tb-btn', toolbar)) {
      const a = b.dataset.act;
      const isTool = a === S.tool || (a === 'shape' && SHAPES.includes(S.tool));
      b.classList.toggle('on', isTool && !(a === 'eraser' && S.eraseAll));
      if (a === 'eraser') b.dataset.tip = S.eraseAll ? 'Borrar todo de una vez' : 'Borrador y borrar todo (B)';
      if (a === 'ai') b.classList.toggle('lit', aiReady());
      const lit = (a === 'zoom' && S.zoom === 'full') || (a === 'lens' && S.zoom === 'lens') || (a === 'spotlight' && S.spotlight)
        || (a === 'curtain' && S.curtain) || (a === 'board' && S.surface === 'board') || (a === 'halo' && S.halo);
      b.classList.toggle('lit', lit);
      if (a === 'shape') b.innerHTML = ico(SHAPES.includes(S.tool) ? S.tool : 'shapes');
      if (a === 'style') b.firstElementChild.style.background = S.color;
    }
    toolbar.classList.toggle('mini', S.tbMini);
    document.body.dataset.tool = S.tool;
  }
  function placeToolbar() {
    const r = toolbar.getBoundingClientRect();
    const pos = S.tbPos || { x: 18, y: Math.max(20, (H - 480) / 2) };
    const x = clamp(pos.x, 4, Math.max(4, W - r.width - 4)), y = clamp(pos.y, 4, Math.max(4, H - r.height - 4));
    toolbar.style.left = x + 'px'; toolbar.style.top = y + 'px';
    toolbar.classList.toggle('right', x > W / 2);
  }
  function makeDraggable(handle, box, onEnd) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, textarea, [contenteditable]')) return;
      const r = box.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
      handle.setPointerCapture(e.pointerId); S.dragging = true; closePops();
      const move = (ev) => {
        const x = clamp(ev.clientX - ox, 4, W - r.width - 4), y = clamp(ev.clientY - oy, 4, H - 40);
        box.style.left = x + 'px'; box.style.top = y + 'px'; box.style.transform = 'none';
      };
      const up = () => {
        S.dragging = false; handle.removeEventListener('pointermove', move);
        if (onEnd) onEnd(box.getBoundingClientRect()); syncInput(); syncWatch(true);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up, { once: true });
    });
  }

  const ACTIONS = {
    zoom: () => toggleZoom('full'), lens: () => toggleZoom('lens'),
    spotlight: () => toggle('spotlight'), halo: () => toggle('halo'), curtain: () => toggle('curtain'),
    undo, redo, clear: clearAll, capture, 'toggle-draw': toggleDraw,
    board: () => toggleBoard(), help: () => openWidget('help'),
    mini: () => { S.tbMini = !S.tbMini; refreshToolbar(); placeToolbar(); save(); syncWatch(true); },
  };
  toolbar.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.act;
    if (['shape', 'style', 'widgets', 'menu', 'board', 'ai', 'eraser'].includes(a)) {
      if (a === 'shape' && !SHAPES.includes(S.tool)) setTool('shape');
      if (a === 'eraser') {
        // Según la opción elegida, el borrador borra todo de una vez o se activa como herramienta.
        if (S.eraseAll) { clearAll(); openId = null; }
        else if (S.tool !== 'eraser') { setTool('eraser'); openId = null; }
      }
      return openPop(a, b);
    }
    closePops();
    if (ACTIONS[a]) ACTIONS[a](); else setTool(a);
  });
  toolbar.addEventListener('dblclick', (e) => { if (e.target.closest('.tb-head') && S.tbMini) ACTIONS.mini(); });
  toolbar.addEventListener('wheel', (e) => {
    const b = e.target.closest('[data-act="spotlight"]');
    if (b && S.spotlight) { S.spotR = clamp(S.spotR + (e.deltaY < 0 ? 20 : -20), 60, 600); fxDirty = true; e.stopPropagation(); }
  }, { passive: true });

  /* ---------- paneles ---------- */
  const pops = $('#popovers');
  let openId = null;
  function closePops() { const had = openId; pops.innerHTML = ''; openId = null; if (had) syncWatch(true); }
  function popHtml(id) {
    if (id === 'shape') {
      return `<h4>Formas</h4>${[['line', 'Línea', 'L'], ['rect', 'Rectángulo', 'C'], ['ellipse', 'Óvalo', 'O'], ['frame', 'Encuadre: oscurece el resto', 'E']]
        .map(([t, n, k]) => `<button class="item${S.tool === t ? ' on' : ''}" data-tool="${t}">${ico(t)}${n}<kbd>${k}</kbd></button>`).join('')}`;
    }
    if (id === 'style') {
      return `<h4>Color</h4><div class="row" style="width:132px">${COLORS.map((c) => `<button class="sw${c === S.color ? ' on' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}</div>
        <h4>Grosor</h4><div class="row">${SIZES.map((s) => `<button class="sz${s === S.size ? ' on' : ''}" data-size="${s}"><i style="width:${s + 3}px;height:${s + 3}px"></i></button>`).join('')}</div>
        <h4>Las anotaciones se borran</h4>
        <button class="item${S.clean === 'smart' ? ' on' : ''}" data-clean="smart">${ico('spark')}Al cambiar la pantalla</button>
        <button class="item${S.clean === 'timed' ? ' on' : ''}" data-clean="timed">${ico('timer')}Solas, a los ${S.fadeSecs} s</button>
        <div class="row secs"${S.clean === 'timed' ? '' : ' hidden'}>${[3, 5, 10, 20].map((n) => `<button class="chip${n === S.fadeSecs ? ' on' : ''}" data-secs="${n}">${n} s</button>`).join('')}</div>
        <button class="item${S.clean === 'manual' ? ' on' : ''}" data-clean="manual">${ico('trash')}Solo cuando yo borre</button>`;
    }
    if (id === 'board') {
      const sw = { white: '#fcfcfa', black: '#15171b', green: '#1f3f35',
        grid: 'repeating-linear-gradient(0deg,#c9d6ea 0 1px,transparent 1px 8px),repeating-linear-gradient(90deg,#c9d6ea 0 1px,#fcfcfa 1px 8px)',
        lines: 'repeating-linear-gradient(0deg,#c9d6ea 0 1px,#fcfcfa 1px 8px)' };
      return `<h4>Pizarra</h4><div class="row" style="width:150px">${Object.keys(BOARDS).map((k) => `<button class="board-sw${S.surface === 'board' && S.boardStyle === k ? ' on' : ''}" data-board="${k}" title="${BOARDS[k].name}" style="background:${sw[k]}"></button>`).join('')}</div>
        <h4>&nbsp;</h4><button class="item" data-do="screen">${ico('close')}Volver a la pantalla</button>`;
    }
    if (id === 'eraser') {
      return `<h4>Borrador</h4>
        <button class="item${S.tool === 'eraser' && !S.eraseAll ? ' on' : ''}" data-tool="eraser">${ico('eraser')}Borrar lo que toco<kbd>B</kbd></button>
        <button class="item" data-do="clearnow">${ico('trash')}Borrar todo ahora<kbd>Supr</kbd></button>
        <button class="toggle${S.eraseAll ? ' on' : ''}" data-do="eraseall"><i></i>Este botón borra todo al presionarlo</button>`;
    }
    if (id === 'ai') {
      const on = aiReady();
      return `<h4>Asistente de IA${on ? ' · ' + AI.st.providerName : ''}</h4>
        <button class="item${on ? '' : ' off'}" data-ai="questions">${ico('quiz')}Preguntas desde la pantalla</button>
        <button class="item${on ? '' : ' off'}" data-ai="clean">${ico('text')}Pasar en limpio lo escrito</button>
        <button class="item${on ? '' : ' off'}" data-ai="notes">${ico('pdf')}Apuntes inteligentes en PDF</button>
        <button class="item" data-widget="aiconf">${ico('plug')}${on ? 'Configurar IA' : 'Conectar mi clave de IA'}</button>`;
    }
    if (id === 'widgets') {
      return `<h4>Herramientas de aula</h4>
        <button class="item" data-widget="timer">${ico('timer')}Temporizador</button>
        <button class="item" data-widget="picker">${ico('dice')}Sorteo y grupos</button>
        <button class="item" data-widget="qr">${ico('qr')}Código QR</button>
        <button class="item" data-widget="banner">${ico('mega')}Cartel</button>`;
    }
    return `<button class="item" data-do="pdf">${ico('pdf')}Exportar apuntes en PDF</button>
      <button class="item" data-do="folder">${ico('folder')}Abrir carpeta de capturas</button>
      <button class="item" data-widget="help">${ico('keys')}Ayuda y acerca de Tiza</button>
      <button class="item" data-do="hide">${ico('eyeoff')}Ocultar Tiza<kbd>Ctrl+Alt+H</kbd></button>
      <button class="item" data-do="quit">${ico('power')}Salir</button>`;
  }
  function openPop(id, anchor) {
    if (openId === id) return closePops();
    closePops(); openId = id; syncWatch();
    const p = el(`<div class="pop" data-solid data-pop="${id}">${popHtml(id)}</div>`);
    pops.appendChild(p);
    const a = anchor.getBoundingClientRect(), t = toolbar.getBoundingClientRect(), r = p.getBoundingClientRect();
    const right = t.left + t.width / 2 < W / 2;
    p.style.left = (right ? t.right + 8 : t.left - r.width - 8) + 'px';
    p.style.top = clamp(a.top - 8, 6, H - r.height - 6) + 'px';
  }
  pops.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, id = openId, anchor = $(`[data-act="${id}"]`, toolbar);
    const reopen = () => { openId = null; openPop(id, anchor); };
    if (d.tool) { if (d.tool === 'eraser' && S.eraseAll) { S.eraseAll = false; save(); } setTool(d.tool); closePops(); }
    else if (d.color) { S.color = d.color; if (S.tool === 'cursor') setTool(S.lastDraw); refreshToolbar(); save(); reopen(); }
    else if (d.size) { S.size = +d.size; save(); reopen(); }
    else if (d.board) { setBoardStyle(d.board); reopen(); }
    else if (d.widget) { closePops(); openWidget(d.widget); }
    else if (d.clean) { S.clean = d.clean; save(); syncWatch(true); reopen(); toast({ smart: 'Las anotaciones se borran cuando cambia la pantalla', timed: `Las anotaciones se borran solas a los ${S.fadeSecs} s`, manual: 'Las anotaciones quedan hasta que las borres' }[S.clean]); }
    else if (d.secs) { S.fadeSecs = +d.secs; save(); reopen(); }
    else if (d.ai) { closePops(); ({ questions: aiQuestions, clean: aiClean, notes: aiNotes })[d.ai](); }
    else if (d.do === 'clearnow') { clearAll(); closePops(); }
    else if (d.do === 'eraseall') {
      S.eraseAll = !S.eraseAll;
      if (S.eraseAll && S.tool === 'eraser') setTool('cursor');
      refreshToolbar(); save(); reopen();
      toast(S.eraseAll ? 'Desde ahora, el botón del borrador borra todo de una vez' : 'El borrador vuelve a borrar solo lo que tocas');
    }
    else if (d.do === 'screen') { toggleBoard(false); closePops(); }
    else if (d.do === 'pdf') exportPdf();
    else if (d.do === 'folder') { api.openFolder(); closePops(); }
    else if (d.do === 'hide') { closePops(); api.hide(); }
    else if (d.do === 'quit') api.quit();
  });

  /* ---------- herramientas de aula ---------- */
  const widgets = $('#widgets');
  let wCount = 0;
  function shell(kind, title, body, cls = '') {
    const w = el(`<div class="widget ${kind} ${cls}" data-solid data-kind="${kind}"><div class="w-head"><span>${title}</span><button data-close title="Cerrar">${ico('close')}</button></div>${body}</div>`);
    widgets.appendChild(w);
    const r = w.getBoundingClientRect();
    const off = (wCount++ % 4) * 18;
    const spot = { timer: [W - r.width - 36, 36], picker: [W - r.width - 36, H * 0.44], qr: [150, H * 0.26], banner: [(W - r.width) / 2, H * 0.7], help: [(W - r.width) / 2, H * 0.14] }[kind] || [(W - r.width) / 2, H * 0.16];
    w.style.left = clamp(spot[0] - off, 8, W - r.width - 8) + 'px';
    w.style.top = clamp(spot[1] + off, 8, H - r.height - 8) + 'px';
    makeDraggable($('.w-head', w), w);
    $('[data-close]', w).addEventListener('click', () => { if (w._stop) w._stop(); w.remove(); syncInput(); syncWatch(true); });
    syncWatch(true);
    return w;
  }
  function beep(times = 3) {
    try {
      const ac = new AudioContext();
      for (let i = 0; i < times; i++) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ac.destination);
        const t = ac.currentTime + i * 0.38;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.start(t); o.stop(t + 0.32);
      }
      setTimeout(() => ac.close(), times * 400 + 300);
    } catch { /* sin audio */ }
  }
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  const WIDGETS = {
    timer() {
      const w = shell('timer', 'Temporizador', `<div class="w-body"><div class="clock">05:00</div><div class="bar"><i></i></div>
        <div class="chips">${[1, 3, 5, 10, 15, 20].map((m) => `<button class="chip" data-min="${m}">${m} min</button>`).join('')}</div>
        <div class="row"><button class="btn" data-a="less">−1</button><button class="btn" data-a="more">+1</button><button class="btn primary" data-a="go">Iniciar</button><button class="btn" data-a="reset">Reiniciar</button></div></div>`);
      const st = { total: 300, left: 300, end: 0, run: false };
      const clock = $('.clock', w), bar = $('.bar i', w), go = $('[data-a="go"]', w);
      const paint = () => { clock.textContent = mmss(Math.ceil(st.left)); bar.style.transform = `scaleX(${st.total ? st.left / st.total : 0})`; go.textContent = st.run ? 'Pausar' : 'Iniciar'; };
      const set = (sec) => { st.total = st.left = clamp(sec, 60, 180 * 60); st.run = false; w.classList.remove('done'); paint(); };
      const iv = setInterval(() => {
        if (!st.run) return;
        st.left = Math.max(0, (st.end - Date.now()) / 1000);
        if (st.left <= 0) { st.run = false; w.classList.add('done'); beep(); }
        paint();
      }, 200);
      w._stop = () => clearInterval(iv);
      w.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.min) set(+b.dataset.min * 60);
        const a = b.dataset.a;
        if (a === 'less') set(st.total - 60);
        if (a === 'more') set(st.total + 60);
        if (a === 'reset') set(st.total);
        if (a === 'go') {
          if (st.left <= 0) st.left = st.total;
          st.run = !st.run; w.classList.remove('done');
          if (st.run) st.end = Date.now() + st.left * 1000;
          paint();
        }
      });
      paint();
    },
    picker() {
      const w = shell('picker', 'Sorteo y grupos', `<div class="w-body"><div class="result empty">Escribe la lista del curso y sortea a un estudiante.</div>
        <div class="row"><button class="btn primary" data-a="pick">Sortear</button><button class="btn" data-a="groups">Grupos de</button><input type="number" min="2" max="12" value="3"></div>
        <label><input type="checkbox" ${S.noRepeat ? 'checked' : ''}> No repetir hasta que salgan todos</label>
        <details ${S.names.trim() ? '' : 'open'}><summary>Lista del curso (un nombre por línea)</summary><textarea placeholder="Ana Rojas&#10;Benjamín Soto&#10;Camila Díaz"></textarea></details></div>`);
      const res = $('.result', w), ta = $('textarea', w), chk = $('input[type=checkbox]', w), num = $('input[type=number]', w);
      ta.value = S.names;
      const list = () => ta.value.split('\n').map((s) => s.trim()).filter(Boolean);
      ta.addEventListener('input', () => { S.names = ta.value; S.picked = []; save(); });
      chk.addEventListener('change', () => { S.noRepeat = chk.checked; S.picked = []; save(); });
      let spin = null;
      w._stop = () => clearInterval(spin);
      w.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b || !b.dataset.a) return;
        const names = list();
        if (!names.length) { res.className = 'result empty'; res.textContent = 'Primero escribe la lista del curso.'; $('details', w).open = true; return; }
        clearInterval(spin);
        if (b.dataset.a === 'pick') {
          let pool = S.noRepeat ? names.filter((n) => !S.picked.includes(n)) : names;
          if (!pool.length) { S.picked = []; pool = names; }
          const winner = pool[Math.floor(Math.random() * pool.length)];
          res.className = 'result'; let n = 0;
          spin = setInterval(() => {
            res.textContent = names[Math.floor(Math.random() * names.length)];
            if (++n > 14) { clearInterval(spin); res.textContent = winner; if (S.noRepeat) S.picked.push(winner); }
          }, 70);
        } else {
          const size = clamp(+num.value || 3, 2, 12), mix = [...names];
          for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
          const count = Math.max(1, Math.round(mix.length / size)), groups = Array.from({ length: count }, () => []);
          mix.forEach((n, i) => groups[i % count].push(n));
          res.className = 'result small';
          res.textContent = groups.map((g, i) => `Grupo ${i + 1}: ${g.join(', ')}`).join('\n');
        }
      });
    },
    qr() {
      const w = shell('qr', 'Código QR', `<div class="w-body"><input type="text" placeholder="Pega aquí un enlace para tus estudiantes"><div class="code">El código aparecerá aquí</div><div class="link"></div></div>`);
      const inp = $('input', w), code = $('.code', w), link = $('.link', w);
      inp.addEventListener('input', () => {
        const v = inp.value.trim(); link.textContent = v.replace(/^https?:\/\//, '');
        if (!v) { code.textContent = 'El código aparecerá aquí'; return; }
        try { const q = qrcode(0, 'M'); q.addData(v); q.make(); code.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
        catch { code.textContent = 'El texto es demasiado largo para un código QR'; }
      });
      setTimeout(() => inp.focus(), 50);
    },
    banner() {
      const msgs = ['Volvemos en 5 minutos', '¿Preguntas?', 'Micrófonos en silencio, por favor', 'Trabajo en grupos', 'Enciendan su cámara, por favor'];
      const w = shell('banner', 'Cartel', `<div class="msg" contenteditable="true" spellcheck="false">${msgs[0]}</div><div class="chips">${msgs.map((m) => `<button class="chip">${m}</button>`).join('')}</div>`);
      w.addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) $('.msg', w).textContent = c.textContent; });
    },
    aiconf() {
      const w = shell('aiconf', 'Asistente de IA', `<div class="w-body">
        <div class="chips provs"><button class="chip" data-prov="gemini">Gemini (Google)</button><button class="chip" data-prov="claude">Claude (Anthropic)</button></div>
        <label>Tu clave de API</label>
        <input type="password" autocomplete="off" spellcheck="false">
        <p class="hint where"></p>
        <div class="row"><button class="btn primary" data-a="connect">Conectar</button><button class="btn" data-a="forget">Olvidar clave</button></div>
        <p class="ai-state"></p>
        <label>Modelo</label><select></select>
        <p class="hint"><b>Privacidad.</b> La clave se guarda cifrada en este computador. La IA solo recibe lo que tú le envías: la zona que marcas, lo que escribiste a mano o las capturas de la clase. Antes de enviar, revisa que no aparezcan nombres, rostros ni notas de tus estudiantes. Cada consulta se cobra en tu cuenta del proveedor.</p></div>`);
      const inp = $('input', w), sel = $('select', w), state = $('.ai-state', w);
      let prov = (AI.st && AI.st.provider) || 'gemini';
      const WHERE = { gemini: 'La obtienes en aistudio.google.com/apikey', claude: 'La obtienes en platform.claude.com, sección API keys' };
      const paint = (msg, bad) => {
        const st = AI.st || { hasKey: {}, models: [] };
        $('.provs .chip', w).forEach((c) => c.classList.toggle('on', c.dataset.prov === prov));
        $('.where', w).textContent = WHERE[prov];
        const has = !!st.hasKey[prov], mine = st.provider === prov;
        inp.placeholder = has ? 'Clave guardada · pega otra para reemplazarla' : 'Pega aquí tu clave';
        $('[data-a="forget"]', w).hidden = !has;
        sel.innerHTML = '';
        for (const m of (mine ? st.models : [])) {
          const o = document.createElement('option'); o.value = m.id; o.textContent = m.name === m.id ? m.id : `${m.name} (${m.id})`; sel.appendChild(o);
        }
        if (mine && st.model) sel.value = st.model;
        sel.disabled = !sel.options.length;
        state.classList.toggle('bad', !!bad);
        state.textContent = msg || (mine && st.ready ? `Conectada con ${st.providerName}. Las funciones de IA están activas.` : has ? 'Hay una clave guardada. Presiona Conectar para activarla.' : 'Sin conectar.');
        refreshToolbar();
      };
      w.addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        try {
          if (b.dataset.prov) {
            prov = b.dataset.prov; inp.value = '';
            if (AI.st && AI.st.hasKey[prov]) AI.st = await ai('provider', { provider: prov });
            paint();
          } else if (b.dataset.a === 'connect') {
            paint('Conectando…');
            AI.st = await ai('connect', { provider: prov, key: inp.value });
            inp.value = ''; paint(); toast(`IA conectada: ${AI.st.providerName}`);
          } else if (b.dataset.a === 'forget') {
            AI.st = await ai('forget', { provider: prov }); paint('Clave eliminada de este computador.');
          }
        } catch (err) { paint(err.message, true); }
      });
      sel.addEventListener('change', async () => { try { AI.st = await ai('model', { model: sel.value }); paint(); } catch (err) { paint(err.message, true); } });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('[data-a="connect"]', w).click(); });
      paint();
    },
    async help() {
      const old = $('.widget.help'); if (old) { old.remove(); return; }
      const info = await api.info();
      shell('help', `Tiza ${info.version} · atajos y ayuda`, `<div class="w-body"><h5>Desde cualquier programa</h5><div class="keys">${info.shortcuts.map((s) => `<span class="${s.ok ? '' : 'bad'}">${s.label}${s.ok ? '' : ' (ocupado por otro programa)'}</span><kbd>${s.accel}</kbd>`).join('')}</div>
        <h5>Mientras dibujas</h5><div class="keys"><span>Lápiz, resaltador, flecha, texto, números</span><kbd>P R F T N</kbd><span>Línea, cuadro, óvalo, encuadre</span><kbd>L C O E</kbd><span>Borrador, láser, cursor</span><kbd>B X V</kbd><span>Colores</span><kbd>1 … 8</kbd><span>Línea recta o figura regular</span><kbd>Mayús</kbd><span>Figura con relleno</span><kbd>Alt</kbd><span>Zoom, lupa y foco: tamaño</span><kbd>Rueda</kbd><span>Salir del modo actual</span><kbd>Esc</kbd></div>
        ${!AI.on ? '' : `<p><b>Asistente de IA (opcional).</b> Con tu propia clave de Gemini o Claude, el botón de la estrella propone preguntas a partir de lo que muestras, pasa en limpio lo escrito a mano y arma apuntes con resumen y glosario.</p>`}
        <p><b>Las anotaciones se borran solas.</b> En el botón de color eliges cómo: cuando cambia la pantalla (pasas de diapositiva o haces scroll), a los pocos segundos, o solo cuando tú decidas. Con Ctrl+Z recuperas lo borrado.</p>
        <p>Para que tus estudiantes vean las anotaciones, comparte la <b>pantalla completa</b> en Zoom, Meet o Teams (no una ventana sola).</p>
        <p class="autor"><b>Tiza</b> fue creada por el profesor <b>Cristian Sepúlveda-Irribarra</b>.<br>© 2026 Cristian Sepúlveda-Irribarra.</p></div>`);
    },
  };
  function openWidget(kind) {
    if (kind !== 'help') { const old = $(`.widget.${kind}`); if (old && kind !== 'banner') { old.querySelector('[data-close]').click(); return; } }
    WIDGETS[kind]();
  }

  /* ---------- asistente de IA ---------- */
  const AI = { st: null, on: true }; // on: false en la edición para Microsoft Store
  async function ai(op, data) { const res = await api.ai(op, data); if (!res.ok) throw new Error(res.error); return res.data; }
  async function aiRefresh() { try { AI.st = await ai('status'); } catch { AI.st = null; } }
  function aiReady() { return !!(AI.st && AI.st.ready); }
  function needAi() {
    if (aiReady()) return false;
    toast('Conecta tu clave de IA para usar esta función'); if (!$('.widget.aiconf')) openWidget('aiconf');
    return true;
  }

  /* Captura la pantalla con las anotaciones, pero sin la barra ni los paneles de Tiza. */
  async function shotImage() {
    S.shooting = true; syncWatch();
    document.body.classList.add('hide-ui');
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(res, 70))));
    try {
      const b64 = await api.captureScreen();
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/jpeg;base64,' + b64; });
      return img;
    } finally {
      document.body.classList.remove('hide-ui');
      setTimeout(() => { S.shooting = false; syncWatch(true); }, 300);
    }
  }
  function cropJpeg(img, rect, maxW = 1600) {
    const kx = img.naturalWidth / W, ky = img.naturalHeight / H;
    const sw = Math.max(1, rect.w * kx), sh = Math.max(1, rect.h * ky), scale = Math.min(1, maxW / sw);
    const c = document.createElement('canvas'); c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
    c.getContext('2d').drawImage(img, rect.x * kx, rect.y * ky, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }

  /* El docente marca la zona que verá la IA: nada se envía sin esa selección. */
  const selector = $('#selector'), selRect = $('#selRect');
  function selectRegion() {
    return new Promise((resolve) => {
      closePops(); commitText();
      S.selecting = { resolve }; selRect.style.display = 'none'; selector.hidden = false; syncInput();
    });
  }
  function endSelect(rect) {
    const sel = S.selecting; if (!sel) return;
    S.selecting = null; selector.hidden = true; syncInput(); sel.resolve(rect);
  }
  selector.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    selector.setPointerCapture(e.pointerId);
    const x0 = e.clientX, y0 = e.clientY;
    const box = (ev) => ({ x: Math.min(x0, ev.clientX), y: Math.min(y0, ev.clientY), w: Math.abs(ev.clientX - x0), h: Math.abs(ev.clientY - y0) });
    const move = (ev) => { const b = box(ev); Object.assign(selRect.style, { display: 'block', left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); };
    selector.addEventListener('pointermove', move);
    selector.addEventListener('pointerup', (ev) => {
      selector.removeEventListener('pointermove', move);
      const b = box(ev), ok = b.w > 24 && b.h > 24;
      if (!ok) toast('Selección cancelada: la zona era muy pequeña');
      endSelect(ok ? b : null);
    }, { once: true });
  });

  function questionsWidget() {
    const old = $('.widget.aiq'); if (old) $('[data-close]', old).click();
    const w = shell('aiq', 'Preguntas para verificar comprensión', `<div class="w-body"><div class="q-state"><i class="spin"></i><span>Preparando la captura…</span></div>
      <div class="q-main" hidden><div class="q-tema"></div><div class="q-text"></div><div class="q-alts"></div><div class="q-exp" hidden></div>
      <div class="row"><button class="btn" data-a="prev">Anterior</button><span class="q-pos"></span><button class="btn" data-a="next">Siguiente</button><button class="btn primary" data-a="reveal">Mostrar respuesta</button></div></div></div>`);
    const st = { d: null, i: 0, shown: false, pick: -1 };
    const paint = () => {
      const q = st.d.preguntas[st.i], alts = $('.q-alts', w);
      $('.q-tema', w).textContent = st.d.tema;
      $('.q-text', w).textContent = q.pregunta;
      alts.innerHTML = '';
      q.alternativas.forEach((a, i) => {
        const b = el(`<button class="q-alt" data-i="${i}"><b>${'ABCDE'[i]}</b><span></span></button>`);
        b.lastElementChild.textContent = a;
        b.classList.toggle('pick', st.pick === i);
        b.classList.toggle('ok', st.shown && i === q.correcta);
        b.classList.toggle('bad', st.shown && st.pick === i && i !== q.correcta);
        alts.appendChild(b);
      });
      const exp = $('.q-exp', w); exp.hidden = !st.shown; exp.textContent = q.explicacion;
      $('.q-pos', w).textContent = `${st.i + 1} de ${st.d.preguntas.length}`;
      $('[data-a="reveal"]', w).textContent = st.shown ? 'Ocultar respuesta' : 'Mostrar respuesta';
    };
    w.addEventListener('click', (e) => {
      if (!st.d) return;
      const alt = e.target.closest('.q-alt'), b = e.target.closest('[data-a]');
      if (alt) st.pick = st.pick === +alt.dataset.i ? -1 : +alt.dataset.i;
      else if (b && b.dataset.a === 'reveal') st.shown = !st.shown;
      else if (b) { const n = st.d.preguntas.length; st.i = (st.i + (b.dataset.a === 'next' ? 1 : n - 1)) % n; st.shown = false; st.pick = -1; }
      else return;
      paint();
    });
    w.setState = (msg, isError) => {
      const q = $('.q-state', w); q.hidden = false; q.classList.toggle('err', !!isError); q.lastElementChild.textContent = msg; $('.q-main', w).hidden = true;
    };
    w.setData = (d) => { st.d = d; st.i = 0; $('.q-state', w).hidden = true; $('.q-main', w).hidden = false; paint(); syncWatch(true); };
    return w;
  }
  async function aiQuestions(rect) {
    if (needAi()) return;
    if (!rect) rect = await selectRegion();
    if (!rect) return;
    const w = questionsWidget();
    try {
      const img = await shotImage();
      w.setState(`Enviando la zona marcada a ${AI.st.providerName}…`);
      w.setData(await ai('questions', { image: cropJpeg(img, rect) }));
    } catch (err) { w.setState(err.message || 'No se pudo consultar a la IA.', true); }
  }

  /* Reemplaza los trazos de lápiz por texto tipografiado en el mismo lugar (se deshace con Ctrl+Z). */
  async function aiClean() {
    if (needAi()) return;
    const L = layer(), strokes = L.objs.filter((o) => o.type === 'pen');
    if (!strokes.length) return toast('No hay nada escrito con el lápiz para pasar en limpio');
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const o of strokes) for (const p of o.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    x0 -= 24; y0 -= 24; x1 += 24; y1 += 24;
    const bw = x1 - x0, bh = y1 - y0, k = Math.min(3, 1600 / bw, 1600 / bh);
    const c = document.createElement('canvas'); c.width = Math.ceil(bw * k); c.height = Math.ceil(bh * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    for (const o of strokes) drawObj(g, { ...o, color: '#111111', size: Math.max(o.size, 2.2 / k) });
    toast(`Enviando lo escrito a ${AI.st.providerName} para pasarlo en limpio…`, 120000);
    try {
      const d = await ai('clean', { image: c.toDataURL('image/jpeg', 0.9).split(',')[1] });
      if (!d.bloques.length) return toast('La IA no encontró texto manuscrito legible');
      const count = {}; let color = strokes[0].color;
      for (const o of strokes) { count[o.color] = (count[o.color] || 0) + 1; if (count[o.color] > (count[color] || 0)) color = o.color; }
      const placed = [];
      for (const b of [...d.bloques].sort((p, q) => p.y - q.y)) {
        const fs = clamp(b.alto / 1000 * bh * 0.78, 14, 140), lines = b.texto.split('\n');
        ictx.save(); ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`;
        const w = Math.max(...lines.map((ln) => ictx.measureText(ln).width)); ictx.restore();
        const t = { type: 'text', color, x: x0 + b.x / 1000 * bw, y: y0 + b.y / 1000 * bh, fs, text: b.texto, w, h: lines.length * fs * 1.25 };
        // Si dos bloques quedaran encimados, el segundo baja hasta quedar libre.
        for (const p of placed) if (t.x < p.x + p.w && p.x < t.x + t.w && t.y < p.y + p.h && p.y < t.y + t.h) t.y = p.y + p.h + fs * 0.15;
        placed.push(t);
      }
      const sent = new Set(strokes);
      L.undo.push(L.objs); L.redo = []; L.objs = [...L.objs.filter((o) => !sent.has(o)), ...placed];
      dirty(); syncWatch(true);
      toast(`Listo: ${placed.length} bloque${placed.length === 1 ? '' : 's'} en limpio · Ctrl+Z vuelve a tu letra`, 4500);
    } catch (err) { toast(err.message || 'No se pudo consultar a la IA.', 6000); }
  }

  async function aiNotes() {
    if (needAi()) return;
    const info = await api.info();
    if (!info.captures) return toast('Todavía no hay capturas en esta clase (usa el botón de cámara)');
    const n = `${info.captures} captura${info.captures === 1 ? '' : 's'}`;
    toast(`Enviando ${n} a ${AI.st.providerName} para preparar los apuntes…`, 300000);
    try { await ai('notes'); toast(`Apuntes inteligentes listos: PDF con ${n}`, 5000); }
    catch (err) { toast(err.message || 'No se pudo consultar a la IA.', 6000); }
  }

  /* ---------- teclado ---------- */
  const KEYS = { v: 'cursor', p: 'pen', r: 'hl', f: 'arrow', l: 'line', c: 'rect', o: 'ellipse', e: 'frame', t: 'text', n: 'step', b: 'eraser', x: 'laser' };
  addEventListener('keydown', (e) => {
    if (S.selecting) {
      if (e.key === 'Escape') endSelect(null);
      if (e.key === 'Enter') endSelect({ x: 0, y: 0, w: W, h: H });
      return;
    }
    if (inputFocused() || S.textAt) { if (e.key === 'Escape') document.activeElement.blur(); return; }
    const k = e.key.toLowerCase();
    if (e.key === 'Escape') {
      if (openId) return closePops();
      if (S.zoom) return toggleZoom(S.zoom);
      if (S.spotlight) return toggle('spotlight');
      if (S.surface === 'board') return toggleBoard(false);
      return setTool('cursor');
    }
    if (e.ctrlKey && !e.altKey) {
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); return undo(); }
      if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); return redo(); }
      return;
    }
    if (e.altKey || e.metaKey) return;
    if (e.key === 'Delete') return clearAll();
    if (k === 'b' && S.eraseAll) return clearAll();
    if (KEYS[k]) return setTool(KEYS[k]);
    if (k === 'z') return toggleZoom('full');
    if (/^[1-8]$/.test(e.key)) { S.color = COLORS[+e.key - 1]; refreshToolbar(); save(); return; }
    if (e.key === '+' || e.key === ']') { S.size = SIZES[Math.min(SIZES.length - 1, SIZES.indexOf(S.size) + 1)]; save(); }
    if (e.key === '-' || e.key === '[') { S.size = SIZES[Math.max(0, SIZES.indexOf(S.size) - 1)]; save(); }
    if (S.surface === 'board' && e.key === 'PageDown') gotoPage(S.page + 1);
    if (S.surface === 'board' && e.key === 'PageUp') gotoPage(S.page - 1);
  });
  addEventListener('focusin', syncInput);
  addEventListener('focusout', () => setTimeout(syncInput, 0));
  addEventListener('contextmenu', (e) => e.preventDefault());

  api.onCommand((c) => { if (ACTIONS[c]) ACTIONS[c](); });

  /* ---------- ajustes ---------- */
  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => api.saveSettings({ ...S.extra, color: S.color, size: S.size, clean: S.clean, fadeSecs: S.fadeSecs, eraseAll: S.eraseAll, boardStyle: S.boardStyle, names: S.names, noRepeat: S.noRepeat, tbPos: S.tbPos, tbMini: S.tbMini, lastDraw: S.lastDraw, visto: true }), 300);
  }

  async function init() {
    const st = await api.loadSettings().catch(() => ({}));
    S.extra = st || {};
    for (const k of ['color', 'size', 'clean', 'fadeSecs', 'eraseAll', 'boardStyle', 'names', 'noRepeat', 'tbPos', 'tbMini', 'lastDraw']) if (st && st[k] !== undefined) S[k] = st[k];
    if (!BOARDS[S.boardStyle]) S.boardStyle = 'white';
    AI.on = (await api.info()).ia !== false;
    if (AI.on) await aiRefresh();
    buildToolbar(); refreshToolbar(); refreshPager(); refreshCurtain();
    resize();
    makeDraggable($('.tb-head', toolbar), toolbar, (r) => { S.tbPos = { x: r.left, y: r.top }; placeToolbar(); save(); });
    addEventListener('resize', resize);
    syncInput();
    requestAnimationFrame(frame);
    if (!st || !st.visto) { openWidget('help'); save(); }
    else toast('Tiza está lista · Ctrl+Alt+D para dibujar');
  }
  init();

  /* Acceso para la prueba automática (npm run prueba). */
  window.__tiza = { S, AI, aiRefresh, aiQuestions, aiClean, aiNotes, setTool, syncWatch, undo, save, toggleZoom, toggleBoard, setBoardStyle, capture, exportPdf, openWidget, openPop, closePops, add, dirty, toolbar };
})();
