'use strict';
/*
 * Arma la página de Tiza. Uso: node web/construir.js [enlace de descarga https://...]
 *   web/tiza-wordpress.html  para pegar en un bloque "HTML personalizado" de WordPress
 *   web/index.html           la misma página completa, para subirla tal cual o revisarla
 * Sin enlace, el botón dice "Descarga disponible pronto" y no lleva a ninguna parte.
 */
const fs = require('fs');
const path = require('path');
const laminas = require('./laminas');
const pkg = require('../package.json');

const GITHUB = 'https://github.com/csepulvedai/tiza';
const enlace = process.argv[2] || '';
if (enlace && !/^https:\/\/[^\s"'<>]+$/.test(enlace)) throw new Error('El enlace de descarga debe empezar con https://');
const here = (f) => path.join(__dirname, f);
const data = (f, mime) => `data:${mime};base64,` + fs.readFileSync(f).toString('base64');

const app = fs.readFileSync(here('../renderer/app.js'), 'utf8');
const icono = (n) => {
  const m = app.match(new RegExp(`^    ${n}: '(.+)',$`, 'm'));
  if (!m) throw new Error('No existe el ícono ' + n);
  return `<svg class="tz-ico" viewBox="0 0 24 24" aria-hidden="true">${m[1]}</svg>`;
};
const zip = here(`../para-compartir/Tiza-${pkg.version}-windows.zip`);
const una = (s) => s.replace(/>\s*\n\s*</g, '><').trim();
const valores = {
  ICONO: data(here('../assets/icon.png'), 'image/png'),
  LAMINA1: una(laminas.placas), LAMINA2: una(laminas.valdivia),
  FOTO_PIZARRA: data(here('img/pizarra.jpg'), 'image/jpeg'),
  FOTO_IA: data(here('img/preguntas-ia.jpg'), 'image/jpeg'),
  VERSION: pkg.version, GITHUB, DRIVE: enlace.replace(/&/g, '&amp;') || '#tz-instalar',
  PESO: Math.round(fs.statSync(zip).size / 1048576) + ' MB',
  BAJAR: enlace ? `<div class="tz-botones"><a class="tz-bajar" href="${enlace.replace(/&/g, '&amp;')}">Descargar desde Drive</a><a class="tz-bajar tz-otra" href="${GITHUB}/releases/latest">Descargar desde GitHub</a></div>` : '<span class="tz-bajar">Descarga disponible pronto</span>',
};
const html = fs.readFileSync(here('plantilla.html'), 'utf8')
  .replace(/\{\{I:(\w+)\}\}/g, (_, n) => icono(n))
  .replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in valores)) throw new Error('Falta ' + k); return valores[k]; });

// WordPress puede alterar "&&" y las líneas en blanco dentro de un script.
const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
if (/&|</.test(script) || /\n\s*\n/.test(html)) throw new Error('El script no puede llevar & ni <, ni haber líneas en blanco');

// En WordPress las imágenes van desde la biblioteca de medios (medios.json); index.html las lleva incrustadas.
let wp = html;
for (const [k, url] of Object.entries(require('./medios.json'))) wp = wp.replace(valores[k], () => url);
fs.writeFileSync(here('tiza-wordpress.html'), wp);
fs.writeFileSync(here('index.html'), `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tiza: raya la pantalla mientras explicas</title>
<meta name="description" content="Aplicación gratuita para Windows: flechas, resaltador, zoom, foco y pizarra sobre cualquier programa, para clases por Zoom, Meet o Teams.">
<style>body{margin:0;overflow-x:clip}</style></head><body>
${html}</body></html>
`);
console.log('Página lista', Math.round(html.length / 1024) + ' KB', enlace ? 'con enlace de descarga' : 'sin enlace de descarga');
