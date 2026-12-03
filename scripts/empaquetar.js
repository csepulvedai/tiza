'use strict';
/*
 * Arma la versión para compartir: una carpeta "Tiza" lista para usar y un .zip.
 * Uso: npm run empaquetar
 *
 * Se usa el ejecutable original de Electron, sin modificarlo (solo cambia el
 * nombre del archivo). No tiene firma digital, así que el Control inteligente de
 * aplicaciones de Windows puede bloquearlo igual.
 *
 * Con --tienda arma solo la carpeta de la edición para Microsoft Store (sin
 * asistente de IA) en para-tienda/contenido/app. La usa scripts/tienda.js.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const src = path.join(root, 'node_modules', 'electron', 'dist');
const TIENDA = process.argv.includes('--tienda');
const outRoot = path.join(root, TIENDA ? 'para-tienda' : 'para-compartir');
const out = TIENDA ? path.join(outRoot, 'contenido', 'app') : path.join(outRoot, 'Tiza');
const SIN_IA = new Set(TIENDA ? ['ia.js', '@anthropic-ai/sdk'] : []);
const dependencies = Object.fromEntries(Object.entries(pkg.dependencies || {}).filter(([n]) => !SIN_IA.has(n)));
const version = TIENDA ? require(path.join(root, 'tienda', 'identidad.json')).version : pkg.version;
const KEEP_LOCALES = new Set(['es.pak', 'es-419.pak', 'en-US.pak']);

if (!fs.existsSync(path.join(src, 'electron.exe'))) throw new Error('Falta Electron: ejecuta "npm install" y "npx install-electron".');
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

fs.cpSync(src, out, {
  recursive: true,
  filter: (p) => {
    const rel = path.relative(src, p);
    if (rel === path.join('resources', 'default_app.asar')) return false;
    if (path.dirname(rel) === 'locales' && !KEEP_LOCALES.has(path.basename(rel))) return false;
    return true;
  },
});
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'Tiza.exe'));
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(out, 'LICENCIA-Tiza.txt'));

const app = path.join(out, 'resources', 'app');
fs.mkdirSync(app, { recursive: true });
for (const item of ['main.js', 'preload.js', 'ia.js', 'renderer', 'assets'].filter((x) => !SIN_IA.has(x))) fs.cpSync(path.join(root, item), path.join(app, item), { recursive: true });
// Se copian las dependencias de la aplicación y, de forma recursiva, las que ellas necesitan.
const pending = Object.keys(dependencies);
const copied = new Set();
while (pending.length) {
  const name = pending.pop();
  if (copied.has(name)) continue;
  const from = path.join(root, 'node_modules', name);
  if (!fs.existsSync(from)) continue; // dependencia opcional no instalada
  copied.add(name);
  // Solo lo que se ejecuta: sin fuentes TypeScript ni mapas, que alargan rutas y pesan.
  fs.cpSync(from, path.join(app, 'node_modules', name), {
    recursive: true,
    filter: (p) => !/[\\/](src|\.github)$/.test(p) && !/\.(map|ts|mts|cts)$/.test(p),
  });
  const dep = JSON.parse(fs.readFileSync(path.join(from, 'package.json'), 'utf8'));
  pending.push(...Object.keys(dep.dependencies || {}));
}
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({
  name: pkg.name, productName: pkg.productName, version, description: pkg.description, main: pkg.main, author: pkg.author, license: pkg.license, dependencies,
  ...(TIENDA ? { edicion: 'tienda' } : {}),
}, null, 2));

if (TIENDA) {
  console.log('Edición para la tienda lista:', out);
  process.exit(0);
}

fs.writeFileSync(path.join(out, 'LEEME.txt'), [
  `Tiza ${pkg.version} - anotación en pantalla para clases en línea`,
  'Creada por el profesor Cristian Sepúlveda-Irribarra.',
  '© 2026 Cristian Sepúlveda-Irribarra. Licencia GPL-3.0 (ver LICENCIA-Tiza.txt).',
  'Código: https://github.com/csepulvedai/tiza',
  '',
  'CÓMO USARLA',
  '1. Descomprime esta carpeta completa en tu computador (por ejemplo, en Documentos).',
  '2. Abre Tiza.exe con doble clic. Aparece una barra flotante a la izquierda de la pantalla.',
  '3. En Zoom, Meet o Teams comparte la PANTALLA COMPLETA (no una ventana) para que tus',
  '   estudiantes vean las anotaciones.',
  '',
  'ATAJOS PRINCIPALES (funcionan desde cualquier programa)',
  '  Ctrl+Alt+D  Dibujar / volver al cursor',
  '  Ctrl+Alt+Z  Zoom            Ctrl+Alt+L  Lupa',
  '  Ctrl+Alt+F  Foco            Ctrl+Alt+C  Cortina',
  '  Ctrl+Alt+P  Pizarra         Ctrl+Alt+X  Borrar todo',
  '  Ctrl+Alt+S  Captura         Ctrl+Alt+H  Ocultar o mostrar Tiza',
  '',
  'Las capturas y los apuntes en PDF se guardan en Imágenes > Tiza.',
  '',
  'ASISTENTE DE IA (OPCIONAL)',
  'Con tu propia clave de Gemini o de Claude (botón de la estrella > Conectar mi clave de IA), Tiza',
  'propone preguntas a partir de lo que muestras, pasa en limpio lo escrito a mano y arma apuntes con',
  'resumen y glosario. La clave se guarda cifrada en tu computador y cada consulta se cobra en tu cuenta.',
  'Sin clave, todo lo demás funciona igual. Antes de enviar algo a la IA, revisa que no aparezcan',
  'nombres, rostros ni notas de tus estudiantes.',
  '',
  'Para cerrar Tiza: botón de tres puntos > Salir, o clic derecho en el ícono junto al reloj.',
  '',
  'Si Windows muestra un aviso al abrirla por primera vez, elige "Más información" y luego',
  '"Ejecutar de todas formas". Tiza funciona sin conexión y no tiene servidor propio: solo si usas',
  'el asistente de IA se envía al proveedor que elegiste lo que tú mismo seleccionas.',
  '',
].join('\r\n'), 'utf8');

const zip = path.join(outRoot, `Tiza-${pkg.version}-windows.zip`);
const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
execFileSync(tar, ['-a', '-c', '-f', zip, '-C', outRoot, 'Tiza'], { stdio: 'inherit' });

const mb = (n) => (n / 1048576).toFixed(0) + ' MB';
console.log('Carpeta lista:', out);
console.log('Zip para compartir:', zip, '(' + mb(fs.statSync(zip).size) + ')');
