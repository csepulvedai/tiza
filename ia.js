'use strict';
/*
 * Tiza — asistente de IA (opcional).
 * Cada docente conecta su propia clave de Gemini o de Claude. La clave se guarda
 * cifrada en este computador (cifrado de Windows) y nunca vuelve a la interfaz.
 * Las consultas van directo al proveedor elegido; Tiza no tiene servidor propio.
 */
const { app, ipcMain, net, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const AnthropicModule = require('@anthropic-ai/sdk');
const Anthropic = AnthropicModule.default || AnthropicModule;

const NAMES = { gemini: 'Gemini', claude: 'Claude' };
// Direcciones fijas: así ninguna variable de entorno del equipo puede desviar las consultas.
const bases = { gemini: 'https://generativelanguage.googleapis.com', claude: 'https://api.anthropic.com' };
// Modelos de Claude que admiten el respaldo automático cuando una solicitud es declinada.
const CLAUDE_FALLBACK = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);
const CLAUDE_DEFAULT = 'claude-opus-5-5';
const MAX_NOTE_IMAGES = 30;

let ctx = null;

/* ---------- configuración y clave cifrada ---------- */
const confFile = () => path.join(app.getPath('userData'), 'ia.json');
function readConf() {
  try { return { provider: 'gemini', model: {}, keys: {}, models: {}, ...JSON.parse(fs.readFileSync(confFile(), 'utf8')) }; }
  catch { return { provider: 'gemini', model: {}, keys: {}, models: {} }; }
}
function writeConf(c) {
  fs.mkdirSync(path.dirname(confFile()), { recursive: true });
  fs.writeFileSync(confFile(), JSON.stringify(c, null, 2), 'utf8');
}
/* Cifrado del sistema operativo. Se usa la variante asíncrona cuando existe
   (la síncrona está en retirada en Electron). */
async function canEncrypt() {
  return safeStorage.isAsyncEncryptionAvailable ? safeStorage.isAsyncEncryptionAvailable() : safeStorage.isEncryptionAvailable();
}
async function encrypt(text) {
  const out = safeStorage.encryptStringAsync ? await safeStorage.encryptStringAsync(text) : safeStorage.encryptString(text);
  return Buffer.from(out).toString('base64');
}
async function getKey(c, provider) {
  const enc = c.keys[provider];
  if (!enc) return null;
  try {
    const buf = Buffer.from(enc, 'base64');
    const out = safeStorage.decryptStringAsync ? await safeStorage.decryptStringAsync(buf) : safeStorage.decryptString(buf);
    return typeof out === 'string' ? out : out.result;
  } catch { return null; }
}
function status() {
  const c = readConf();
  const p = c.provider;
  return {
    provider: p, providerName: NAMES[p], model: c.model[p] || null, models: c.models[p] || [],
    hasKey: { gemini: !!c.keys.gemini, claude: !!c.keys.claude },
    ready: !!(c.keys[p] && c.model[p]),
  };
}

class AiError extends Error {}
const fail = (msg) => { throw new AiError(msg); };

/* ---------- Gemini (interfaz HTTP) ---------- */
function geminiHttpError(statusCode, body) {
  const detail = body && body.error && body.error.message ? ` (${String(body.error.message).slice(0, 160)})` : '';
  if (statusCode === 400 && /API key/i.test(detail)) return 'La clave de Gemini no es válida.';
  if (statusCode === 401 || statusCode === 403) return 'La clave de Gemini no es válida o no tiene permiso para este modelo.';
  if (statusCode === 404) return 'El modelo elegido ya no está disponible. Elige otro en Configurar IA.';
  if (statusCode === 429) return 'Se alcanzó el límite de uso de tu cuenta de Gemini. Espera un momento y vuelve a intentar.';
  if (statusCode >= 500) return 'Gemini no está respondiendo en este momento. Intenta de nuevo en unos segundos.';
  return `Gemini rechazó la solicitud${detail}.`;
}
async function geminiFetch(key, urlPath, body, timeoutMs) {
  let res;
  try {
    res = await net.fetch(bases.gemini + urlPath, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-goog-api-key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    fail(err && err.name === 'TimeoutError' ? 'Gemini tardó demasiado en responder.' : 'No se pudo conectar con Gemini. Revisa tu conexión a internet.');
  }
  let json = null;
  try { json = await res.json(); } catch { /* cuerpo vacío o no JSON */ }
  if (!res.ok) { const e = new AiError(geminiHttpError(res.status, json)); e.status = res.status; throw e; }
  return json || {};
}
function geminiRank(id) {
  const v = /gemini-(\d+(?:\.\d+)?)/.exec(id);
  let score = v ? parseFloat(v[1]) * 100 : 0;
  if (/preview|exp/.test(id)) score -= 5;
  if (/lite|nano/.test(id)) score -= 2;
  if (/flash/.test(id)) score += 1;
  return score;
}
async function geminiModels(key) {
  const out = [];
  let token = '';
  for (let page = 0; page < 5; page++) {
    const json = await geminiFetch(key, `/v1beta/models?pageSize=200${token ? '&pageToken=' + encodeURIComponent(token) : ''}`, null, 30000);
    for (const m of json.models || []) {
      const id = String(m.name || '').replace(/^models\//, '');
      const methods = m.supportedGenerationMethods;
      if (!id || (Array.isArray(methods) && !methods.includes('generateContent'))) continue;
      if (!/^gemini/.test(id) || /tts|image|embedding|live|audio|veo|imagen|aqa|robotics|computer-use/.test(id)) continue;
      out.push({ id, name: m.displayName || id });
    }
    token = json.nextPageToken;
    if (!token) break;
  }
  return out.sort((a, b) => geminiRank(b.id) - geminiRank(a.id));
}
async function geminiRun(key, model, task, images, timeoutMs) {
  const parts = [...images.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } })), { text: task.user }];
  const body = (withSchema) => ({
    systemInstruction: { parts: [{ text: task.system }] },
    contents: [{ role: 'user', parts }],
    generationConfig: { responseMimeType: 'application/json', ...(withSchema ? { responseJsonSchema: task.schema } : {}) },
  });
  const url = `/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  let json;
  try { json = await geminiFetch(key, url, body(true), timeoutMs); }
  catch (err) {
    // Algunos modelos no aceptan el esquema: se reintenta pidiendo solo JSON.
    if (err.status !== 400 || /clave/.test(err.message)) throw err;
    json = await geminiFetch(key, url, body(false), timeoutMs);
  }
  if (json.promptFeedback && json.promptFeedback.blockReason) fail('Gemini bloqueó esta solicitud por sus filtros de contenido.');
  const cand = (json.candidates || [])[0];
  const text = cand && cand.content && (cand.content.parts || []).map((p) => p.text || '').join('');
  if (!text) fail('Gemini no entregó una respuesta. Intenta de nuevo.');
  if (cand.finishReason === 'MAX_TOKENS') fail('La respuesta de Gemini quedó incompleta. Intenta con una zona más pequeña.');
  return text;
}

/* ---------- Claude (SDK oficial de Anthropic) ---------- */
function claudeClient(key, timeoutMs) {
  return new Anthropic({
    apiKey: key, authToken: null, baseURL: bases.claude, timeout: timeoutMs, maxRetries: 1,
    fetch: (url, init) => net.fetch(url, init), // usa la red del sistema (proxy institucional incluido)
  });
}
function claudeError(err) {
  if (err instanceof AiError) return err;
  if (err instanceof Anthropic.AuthenticationError) return new AiError('La clave de Claude no es válida.');
  if (err instanceof Anthropic.PermissionDeniedError) return new AiError('Tu clave de Claude no tiene permiso para usar este modelo.');
  if (err instanceof Anthropic.NotFoundError) return new AiError('El modelo elegido ya no está disponible. Elige otro en Configurar IA.');
  if (err instanceof Anthropic.RateLimitError) return new AiError('Se alcanzó el límite de uso de tu cuenta de Claude. Espera un momento y vuelve a intentar.');
  if (err instanceof Anthropic.APIConnectionTimeoutError) return new AiError('Claude tardó demasiado en responder.');
  if (err instanceof Anthropic.APIConnectionError) return new AiError('No se pudo conectar con Claude. Revisa tu conexión a internet.');
  if (err instanceof Anthropic.APIError) {
    if (err.status >= 500) return new AiError('Claude no está respondiendo en este momento. Intenta de nuevo en unos segundos.');
    return new AiError(`Claude rechazó la solicitud (${String(err.message).slice(0, 160)}).`);
  }
  return new AiError('Ocurrió un error inesperado al consultar a Claude.');
}
async function claudeModels(key) {
  const client = claudeClient(key, 30000);
  const out = [];
  try {
    for await (const m of client.models.list({ limit: 100 })) out.push({ id: m.id, name: m.display_name || m.id });
  } catch (err) { throw claudeError(err); }
  const i = out.findIndex((m) => m.id === CLAUDE_DEFAULT);
  if (i > 0) out.unshift(out.splice(i, 1)[0]);
  return out;
}
async function claudeRun(key, model, task, images, timeoutMs) {
  const client = claudeClient(key, timeoutMs);
  const base = {
    model,
    max_tokens: 16000,
    system: task.system,
    messages: [{
      role: 'user',
      content: [
        ...images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })),
        { type: 'text', text: task.user },
      ],
    }],
  };
  const structured = { output_config: { format: { type: 'json_schema', schema: task.schema } } };
  let res;
  try {
    try {
      // Salida estructurada y, en los modelos que lo admiten, respaldo automático
      // en otro modelo si la solicitud es declinada.
      res = CLAUDE_FALLBACK.has(model)
        ? await client.beta.messages.create({ ...base, ...structured, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
        : await client.messages.create({ ...base, ...structured });
    } catch (err) {
      // Un modelo anterior puede no aceptar estas opciones: se reintenta en su forma básica.
      if (!(err instanceof Anthropic.BadRequestError)) throw err;
      res = await client.messages.create(base);
    }
  } catch (err) { throw claudeError(err); }
  if (res.stop_reason === 'refusal') fail('Claude declinó responder esta solicitud.');
  if (res.stop_reason === 'max_tokens') fail('La respuesta de Claude quedó incompleta. Intenta con una zona más pequeña.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (!text) fail('Claude no entregó una respuesta. Intenta de nuevo.');
  return text;
}

/* ---------- tareas ---------- */
const str = { type: 'string' };
const int = { type: 'integer' };
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const arr = (items) => ({ type: 'array', items });

const TASKS = {
  questions: {
    system: `Eres asistente de un docente que está dando una clase en línea. Recibes una imagen de lo que el docente muestra en pantalla en este momento: puede ser una diapositiva, un documento, una página web o una pizarra con anotaciones a mano.

Tu tarea es proponer tres preguntas de selección múltiple que permitan verificar, en un par de minutos, si los estudiantes comprendieron lo que se muestra. Las preguntas se proyectarán frente al curso, así que deben poder leerse rápido: enunciado de una o dos líneas y cuatro alternativas cortas, con una sola correcta. Apunta a la comprensión y a la aplicación de las ideas, no a recordar frases textuales. Las alternativas incorrectas deben reflejar errores que un estudiante cometería de verdad. La explicación, de una o dos oraciones, es la que el docente leerá al revelar la respuesta.

Básate solo en lo que se ve en la imagen. Escribe en español de Chile, salvo que el contenido esté en otro idioma. El campo "correcta" es la posición de la alternativa correcta, contando desde 0.`,
    user: 'Esta es la zona de la pantalla que seleccionó el docente. Propón las tres preguntas.',
    schema: obj({ tema: str, preguntas: arr(obj({ pregunta: str, alternativas: arr(str), correcta: int, explicacion: str })) }),
    check(d) {
      d.preguntas = (d.preguntas || []).filter((q) => q && q.pregunta && Array.isArray(q.alternativas) && q.alternativas.length >= 2)
        .map((q) => ({ ...q, alternativas: q.alternativas.slice(0, 5).map(String), correcta: Math.max(0, Math.min(q.alternativas.length - 1, Math.round(Number(q.correcta)) || 0)), explicacion: String(q.explicacion || '') }));
      if (!d.preguntas.length) fail('La IA no logró formular preguntas con esa imagen. Prueba con una zona que tenga más contenido.');
      d.tema = String(d.tema || '');
      return d;
    },
  },
  clean: {
    system: `Recibes la imagen de lo que un docente escribió a mano con el mouse o un lápiz digital sobre una pizarra durante su clase. Los trazos están en negro sobre fondo blanco. Tu tarea es transcribir ese texto manuscrito para que una aplicación lo reemplace por texto tipografiado en el mismo lugar.

Agrupa lo escrito en bloques: cada bloque es una línea, o un grupo de líneas contiguas que forman una unidad (un título, una frase, un ítem de una lista, una fórmula). Para cada bloque entrega:
- "texto": la transcripción, corrigiendo ortografía y tildes sin cambiar el sentido ni agregar contenido. Si el bloque ocupa varias líneas, sepáralas con saltos de línea. Las fórmulas van en texto plano legible (x², √, ≤, →).
- "x", "y": la esquina superior izquierda del bloque en la imagen, en enteros de 0 a 1000, donde (0, 0) es la esquina superior izquierda de la imagen y (1000, 1000) la inferior derecha.
- "alto": la altura de UNA línea de texto de ese bloque, en la misma escala de 0 a 1000 respecto del alto de la imagen.

Ignora flechas, subrayados, figuras y trazos que no sean texto. Si no hay texto manuscrito legible, devuelve la lista de bloques vacía.`,
    user: 'Transcribe el texto manuscrito de esta imagen.',
    schema: obj({ bloques: arr(obj({ texto: str, x: int, y: int, alto: int })) }),
    check(d) {
      const n = (v) => Math.max(0, Math.min(1000, Math.round(Number(v)) || 0));
      d.bloques = (d.bloques || []).filter((b) => b && String(b.texto || '').trim())
        .map((b) => ({ texto: String(b.texto).trim(), x: n(b.x), y: n(b.y), alto: Math.max(15, n(b.alto)) }));
      return d;
    },
  },
  notes: {
    system: `Recibes, en orden, las capturas de pantalla que un docente tomó durante una clase en línea. Incluyen sus anotaciones a mano: flechas, destacados, números y texto. Con ellas se armará un documento de apuntes para sus estudiantes.

Entrega:
- "titulo": un título para la clase.
- "resumen": dos o tres párrafos que expliquen de qué trató la clase y cómo se conectan las ideas.
- "capturas": para cada captura, en el mismo orden y con su número (la primera es la 1), un título breve y una explicación de dos a cuatro oraciones sobre lo que muestra y lo que el docente destacó con sus anotaciones.
- "glosario": entre tres y ocho términos centrales, cada uno con una definición de una oración.
- "preguntas": entre tres y cinco preguntas de repaso de respuesta abierta.

Básate solo en lo que se ve en las capturas: si algo no se alcanza a leer, no lo inventes ni lo completes de memoria. Escribe para estudiantes, en español de Chile, con un tono claro y cercano, salvo que el contenido esté en otro idioma.`,
    user: 'Estas son las capturas de la clase, en orden. Prepara los apuntes.',
    schema: obj({ titulo: str, resumen: arr(str), capturas: arr(obj({ numero: int, titulo: str, explicacion: str })), glosario: arr(obj({ termino: str, definicion: str })), preguntas: arr(str) }),
    check(d) {
      d.titulo = String(d.titulo || 'Apuntes de la clase');
      d.resumen = (Array.isArray(d.resumen) ? d.resumen : [d.resumen]).filter(Boolean).map(String);
      d.capturas = (d.capturas || []).filter((c) => c && c.numero);
      d.glosario = (d.glosario || []).filter((g) => g && g.termino);
      d.preguntas = (d.preguntas || []).filter(Boolean).map(String);
      return d;
    },
  },
};

function parseJson(text) {
  const t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { /* se intenta con el primer objeto que aparezca */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { /* sigue abajo */ } }
  fail('La IA respondió en un formato que no se pudo leer. Intenta de nuevo.');
}

async function run(taskName, images, timeoutMs = 120000) {
  const task = TASKS[taskName];
  if (!task) fail('Función de IA desconocida.');
  const c = readConf();
  const provider = c.provider, key = await getKey(c, provider), model = c.model[provider];
  if (!key || !model) fail('Primero conecta tu clave en Configurar IA.');
  if (!images.length) fail('No hay imagen para enviar.');
  const text = provider === 'claude'
    ? await claudeRun(key, model, task, images, timeoutMs)
    : await geminiRun(key, model, task, images, timeoutMs);
  return task.check(parseJson(text));
}

/* ---------- operaciones que pide la interfaz ---------- */
const OPS = {
  status: () => status(),
  async connect({ provider, key }) {
    if (!NAMES[provider]) fail('Proveedor desconocido.');
    const c = readConf();
    const fresh = String(key || '').trim();
    const useKey = fresh || await getKey(c, provider);
    if (!useKey) fail('Pega tu clave para conectar.');
    if (fresh && !(await canEncrypt())) fail('Este equipo no permite guardar la clave cifrada, así que Tiza no la almacenará.');
    const models = provider === 'claude' ? await claudeModels(useKey) : await geminiModels(useKey);
    if (!models.length) fail(`La clave funciona, pero ${NAMES[provider]} no devolvió modelos compatibles.`);
    if (fresh) c.keys[provider] = await encrypt(fresh);
    c.provider = provider;
    c.models[provider] = models;
    if (!models.some((m) => m.id === c.model[provider])) c.model[provider] = models[0].id;
    writeConf(c);
    return status();
  },
  provider({ provider }) {
    if (!NAMES[provider]) fail('Proveedor desconocido.');
    const c = readConf(); c.provider = provider; writeConf(c);
    return status();
  },
  model({ model }) {
    const c = readConf();
    if (!(c.models[c.provider] || []).some((m) => m.id === model)) fail('Ese modelo no está en la lista.');
    c.model[c.provider] = model; writeConf(c);
    return status();
  },
  forget({ provider }) {
    const c = readConf();
    delete c.keys[provider]; delete c.model[provider]; delete c.models[provider];
    writeConf(c);
    return status();
  },
  async questions({ image }) { return run('questions', [image]); },
  async clean({ image }) { return run('clean', [image]); },
  async notes() {
    const caps = ctx.captures();
    if (!caps.length) fail('Todavía no hay capturas en esta clase. Usa el botón de cámara durante la clase.');
    if (caps.length > MAX_NOTE_IMAGES) fail(`Hay ${caps.length} capturas y los apuntes inteligentes admiten hasta ${MAX_NOTE_IMAGES}. Exporta el PDF simple desde el menú de tres puntos.`);
    const images = caps.map((cap) => ctx.jpegOf(cap.file, 1400));
    const notes = await run('notes', images, 300000);
    const s = status();
    notes.credito = `${s.providerName} (${s.model})`;
    return ctx.exportPdf(notes);
  },
};

function init(context) {
  ctx = context;
  ipcMain.handle('ai', async (_e, op, data) => {
    try {
      if (!OPS[op]) fail('Operación desconocida.');
      return { ok: true, data: await OPS[op](data || {}) };
    } catch (err) {
      if (!(err instanceof AiError)) console.error('IA:', err);
      return { ok: false, error: err instanceof AiError ? err.message : 'Ocurrió un error inesperado en el asistente de IA.' };
    }
  });
}

module.exports = { init, setBases: (b) => Object.assign(bases, b), confFile };
