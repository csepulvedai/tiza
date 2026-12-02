# Tiza

![Tiza: raya la pantalla mientras explicas. Aplicación gratuita para Windows](web/img/tiza-compartir.jpg)

Tiza es una aplicación gratuita para Windows que pone flechas, resaltador, zoom, foco y pizarra sobre cualquier programa. Tus estudiantes lo ven en Zoom, Meet o Teams cuando compartes la pantalla completa. Las anotaciones se borran solas cuando cambias de lámina.

Puedes probar una demostración en [cristiansepulvedai.com/tiza](https://cristiansepulvedai.com/tiza/).

## Cómo descargarla desde GitHub

No necesitas una cuenta de GitHub ni saber programar.

1. Abre la [última versión de Tiza](https://github.com/csepulvedai/tiza/releases/latest).
2. Baja hasta **Assets** y haz clic en el archivo que termina en `-windows.zip` (141 MB). Los archivos "Source code" son solo el código y no sirven para usar la aplicación.
3. Cuando termine la descarga, haz clic derecho sobre el zip y elige **Extraer todo**. Extrae la carpeta completa, por ejemplo en Documentos.
4. Abre la carpeta `Tiza` y haz doble clic en `Tiza.exe`. La barra aparece a la izquierda de la pantalla.

El mismo archivo está en [Google Drive](https://drive.google.com/file/d/1m16gRhGjt4VCK0AI48dAvvHnT7gFrbon/view).

### Antes de descargar

- Funciona solo en Windows. Está probada en Windows 11.
- Tiza no tiene un certificado de firma propio, así que Windows puede mostrar un aviso la primera vez o bloquearla en algunos equipos. Si es un computador de tu institución, consulta antes con soporte.
- No se actualiza sola: para tener una versión nueva, vuelve a descargarla y reemplaza la carpeta.

## Qué trae

- **Para señalar:** lápiz, resaltador, texto, formas, flechas, números de pasos, puntero láser y halo del cursor.
- **Para dirigir la mirada:** zoom, lupa, foco y cortina.
- **Para la clase:** pizarra con páginas, temporizador, sorteo y grupos, código QR, carteles, capturas y apuntes en PDF.
- **Asistente de IA (opcional y experimental):** preguntas desde la pantalla, pasar en limpio lo escrito y apuntes inteligentes, con tu propia clave de Gemini o Claude. La clave se guarda cifrada en tu computador.

El atajo `Ctrl+Alt+D` activa el dibujo y vuelve al cursor. El resto está en la ayuda de la aplicación.

## Para modificarla

Necesitas [Node.js](https://nodejs.org/) en Windows.

```powershell
git clone https://github.com/csepulvedai/tiza.git
cd tiza
npm install
npm start
```

La estructura del código, la prueba automática y el empaquetado están explicados en [LEEME.md](LEEME.md).

## Autoría y licencia

Tiza fue creada por el profesor Cristian Sepúlveda-Irribarra. © 2026 Cristian Sepúlveda-Irribarra.

Se distribuye con la licencia [GPL-3.0](LICENSE): puedes usarla, estudiarla, modificarla y compartirla. Si distribuyes una versión modificada, debes compartir también su código con la misma licencia. Se entrega sin garantía.
