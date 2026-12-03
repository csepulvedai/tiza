# Tiza

Anotación en pantalla para clases en línea: una capa transparente sobre todo el escritorio, con barra flotante, que funciona con Zoom, Meet o Teams al compartir la pantalla completa.

Creada por el profesor Cristian Sepúlveda-Irribarra. © 2026 Cristian Sepúlveda-Irribarra.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm start` | Abre Tiza desde el código fuente. |
| `npm run prueba` | Prueba automática (48 comprobaciones; la IA se prueba contra un servidor simulado, sin clave real). Deja imágenes e informe en `prueba/`. |
| `npm run empaquetar` | Arma `para-compartir/Tiza/` y el `.zip` para enviar a otros docentes. |
| `npm run tienda` | Arma el paquete MSIX para Microsoft Store, sin asistente de IA. Ver `tienda/PASOS.md`. |
| `npm run icono` | Regenera `assets/icon.png`. |

## Estructura

- `main.js`: ventana transparente, atajos globales, capturas, PDF de apuntes y vigilancia de cambios en pantalla.
- `ia.js`: asistente de IA opcional (Gemini o Claude con la clave de cada docente, guardada cifrada en su equipo).
- `preload.js`: puente entre la ventana y el proceso principal.
- `renderer/app.js`: motor de dibujo, zoom, lupa, foco, pizarra y herramientas de aula.
- `scripts/`: prueba automática, empaquetado e ícono.
- `tienda/`: datos, íconos y textos para Microsoft Store.
- `web/`: página de presentación. `node web/construir.js https://enlace-de-descarga` arma `tiza-wordpress.html` (para un bloque HTML personalizado de WordPress) e `index.html` (página completa). `electron web/fotos.js` rehace las fotos de la interfaz.

## Dos cosas que conviene saber

**Windows con Control de aplicaciones inteligente.** En equipos con esa protección activa, Windows bloquea los ejecutables sin firma digital. El empaquetado usa el ejecutable original de Electron sin modificarlo (solo cambia el nombre del archivo), pero tampoco tiene firma y Windows lo puede bloquear igual. Otra consecuencia es que `Tiza.exe` muestra el ícono de Electron; el ícono de Tiza aparece en la bandeja del sistema. Para tener instalador e ícono propios hace falta un certificado de firma de código.

Por la misma razón, si `npm install` falla al descargar Electron, se descomprime a mano el `.zip` que queda en `%LOCALAPPDATA%\electron\Cache` dentro de `node_modules/electron/dist` y se crea `node_modules/electron/path.txt` con el texto `electron.exe`.

**El zoom y la lupa trabajan sobre una imagen congelada** de la pantalla. Lo que se dibuja con zoom queda en su lugar al salir, pero un video no sigue corriendo mientras el zoom está activo.
