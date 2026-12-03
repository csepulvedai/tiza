# Ficha de Tiza para Microsoft Store

Textos para copiar en Partner Center. Idioma de la ficha: español (Chile).

## Datos generales

- **Nombre:** Tiza. Si está ocupado: "Tiza: anotación en pantalla" o "Tiza para docentes".
- **Categoría:** Educación.
- **Precio:** gratis, sin compras dentro de la aplicación.
- **Política de privacidad:** dirección de la página creada con `privacidad.html`.
- **Sitio web:** https://cristiansepulvedai.com/tiza/
- **Soporte:** https://github.com/csepulvedai/tiza/issues
- **¿Recopila o transmite datos personales?** No.
- **¿Usa IA generativa?** No, esta edición no trae el asistente.

## Descripción breve

Raya la pantalla mientras explicas: flechas, resaltador, zoom, foco y pizarra sobre cualquier programa.

## Descripción

Tiza pone flechas, resaltador, zoom, foco y pizarra sobre cualquier programa de tu computador. Está pensada para clases en línea: al compartir la pantalla completa en Zoom, Meet o Teams, tus estudiantes ven lo que vas marcando.

Las anotaciones se borran solas cuando cambias de lámina, así que no tienes que detener la explicación para limpiar la pantalla. Si prefieres borrarlas tú, lo eliges en el botón de color.

Para señalar: lápiz, resaltador, texto, formas, flechas, números de pasos, puntero láser y halo del cursor.

Para dirigir la mirada: zoom, lupa, foco y cortina.

Para la clase: pizarra con páginas, temporizador, sorteo y grupos, código QR, carteles, capturas y apuntes en PDF.

Es gratuita, no pide cuenta y funciona sin conexión. Tus capturas y apuntes quedan en tu computador.

Tiza fue creada por el profesor Cristian Sepúlveda-Irribarra. Es software libre con licencia GPL-3.0 y su código está en github.com/csepulvedai/tiza.

## Características

- Anota sobre cualquier programa
- Las anotaciones se borran solas al cambiar de lámina
- Zoom, lupa, foco y cortina
- Pizarra con páginas
- Temporizador, sorteo y grupos
- Capturas y apuntes de la clase en PDF
- Atajos de teclado desde cualquier programa

## Palabras clave

anotar pantalla, pizarra, docentes, clases en línea, lupa, resaltador, educación

## Imágenes (carpeta `ficha/`)

- `captura-1-anotar.png`: Señala sobre tu lámina mientras explicas.
- `captura-2-foco.png`: Con el foco, todos miran el mismo punto.
- `captura-3-pizarra.png`: Pizarra, temporizador y grupos sin salir de la clase.
- `logo-300.png`, `logo-1080.png` y `poster-720x1080.png`: logos de la ficha.

## Justificación de runFullTrust (en inglés, la lee el equipo de revisión)

Tiza is a desktop (Win32) application built with Electron and packaged as MSIX. It needs runFullTrust to run its desktop executable, which draws a transparent always-on-top annotation layer over other windows, registers global keyboard shortcuts, captures the screen for its zoom and magnifier tools, and saves the user's screenshots and PDF notes in the Pictures folder. It does not request elevation, install drivers or services, or send data over the network.

## Notas para la certificación (en inglés)

No account is required. On launch, a floating toolbar appears on the left side of the screen; the app has no taskbar window and also shows an icon in the notification area. Press Ctrl+Alt+D to start or stop drawing. To exit, open the three-dot menu on the toolbar and choose "Salir", or right-click the notification area icon. This edition has no AI features.
