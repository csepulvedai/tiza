'use strict';
/*
 * Arma el paquete MSIX para Microsoft Store. Uso: npm run tienda
 * El paquete va sin firma: la tienda lo firma al publicarlo.
 * Los datos de tienda/identidad.json salen de Partner Center, sección "Product identity".
 * Necesita makeappx y makepri (paquete NuGet Microsoft.Windows.SDK.BuildTools).
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const id = require(path.join(root, 'tienda', 'identidad.json'));
const bin = process.env.SDK_BUILDTOOLS || path.join(root, '..', 'herramientas', 'sdk-buildtools', 'bin', '10.0.28000.0', 'x64');
const outRoot = path.join(root, 'para-tienda');
const dir = path.join(outRoot, 'contenido');
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const run = (exe, args) => execFileSync(path.join(bin, exe), args, { stdio: ['ignore', 'pipe', 'inherit'] });

// La tienda exige cuatro números, el primero mayor que 0 y el último en 0.
if (!/^[1-9]\d*\.\d+\.\d+$/.test(id.version)) throw new Error('La versión debe tener la forma 1.0.0 y partir de 1.');

execFileSync(process.execPath, [path.join(__dirname, 'empaquetar.js'), '--tienda'], { stdio: 'inherit' });
fs.cpSync(path.join(root, 'tienda', 'iconos'), path.join(dir, 'iconos'), { recursive: true });

fs.writeFileSync(path.join(dir, 'AppxManifest.xml'), `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap rescap">
  <Identity Name="${esc(id.name)}" Publisher="${esc(id.publisher)}" Version="${id.version}.0" ProcessorArchitecture="x64"/>
  <Properties>
    <DisplayName>${esc(id.displayName)}</DisplayName>
    <PublisherDisplayName>${esc(id.publisherDisplayName)}</PublisherDisplayName>
    <Logo>iconos\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0"/>
  </Dependencies>
  <Resources><Resource Language="es"/></Resources>
  <Applications>
    <Application Id="Tiza" Executable="app\\Tiza.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="${esc(id.displayName)}" Description="Anotación en pantalla para clases en línea"
        BackgroundColor="transparent" Square150x150Logo="iconos\\Square150x150Logo.png" Square44x44Logo="iconos\\Square44x44Logo.png">
        <uap:DefaultTile Wide310x150Logo="iconos\\Wide310x150Logo.png" Square71x71Logo="iconos\\Square71x71Logo.png" Square310x310Logo="iconos\\Square310x310Logo.png"/>
      </uap:VisualElements>
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust"/>
  </Capabilities>
</Package>
`, 'utf8');

// Índice de recursos: permite que Windows elija el tamaño de ícono adecuado.
const conf = path.join(outRoot, 'priconfig.xml');
run('makepri.exe', ['createconfig', '/cf', conf, '/dq', 'es', '/o']);
// Solo se indexan los íconos, no los archivos de la aplicación.
const solo = path.join(outRoot, 'indice');
fs.rmSync(solo, { recursive: true, force: true });
fs.mkdirSync(solo, { recursive: true });
fs.cpSync(path.join(dir, 'iconos'), path.join(solo, 'iconos'), { recursive: true });
fs.writeFileSync(conf, fs.readFileSync(conf, 'utf8').replace(/<packaging>[\s\S]*?<\/packaging>/, ''));
run('makepri.exe', ['new', '/pr', solo, '/cf', conf, '/mn', path.join(dir, 'AppxManifest.xml'), '/of', path.join(dir, 'resources.pri'), '/o']);
fs.rmSync(solo, { recursive: true, force: true });
fs.rmSync(conf, { force: true });

const msix = path.join(outRoot, `Tiza-${id.version}${id.pendiente ? '-BORRADOR' : ''}.msix`);
run('makeappx.exe', ['pack', '/d', dir, '/p', msix, '/o']);
console.log('Paquete:', msix, `(${(fs.statSync(msix).size / 1048576).toFixed(0)} MB)`);
if (id.pendiente) console.log('BORRADOR: falta completar tienda/identidad.json con los datos de Partner Center y quitar "pendiente". No sirve para enviar.');
