# Cómo publicar Tiza en Microsoft Store

## Lo que hace el profesor

1. Entrar a https://storedeveloper.microsoft.com con una cuenta Microsoft personal y elegir cuenta individual. Pide documento de identidad y selfie. Antes de aceptar, revisar que Chile aparezca y qué datos de contacto serán públicos.
2. En Partner Center, crear un producto nuevo de tipo MSIX y reservar el nombre.
3. Abrir "Product identity" y copiar tres datos: `Package/Identity/Name`, `Package/Identity/Publisher` y `PublisherDisplayName`. No son contraseñas: van dentro del paquete y son públicos.

## Lo que sigue

4. Pegar esos datos en `identidad.json`, poner en `displayName` el nombre reservado y borrar la línea `pendiente`.
5. Ejecutar `npm run tienda`. Deja `para-tienda/Tiza-1.0.0.msix`, sin firma: la tienda lo firma al publicarlo.
6. Publicar `privacidad.html` como página del sitio y poner su dirección en la ficha.
7. Subir el paquete, completar la ficha con `FICHA.md` y responder el cuestionario de edades.
8. Para la primera publicación, limitar la visibilidad si Partner Center lo permite. Instalar desde la tienda y comprobar que Windows la abre con el Control inteligente de aplicaciones activo.
9. Solo si abre bien, hacerla pública y actualizar la página de Tiza.

## Antes de enviar

En el equipo del profesor Windows bloquea Electron sin firma, por lo que la prueba automática (`npm run prueba` y `electron . --selftest --tienda`) se corre en una máquina Windows de GitHub (`.github/workflows/prueba.yml`).

En cada versión nueva hay que subir el número de `version` en `identidad.json`. La tienda no acepta versiones que partan en 0.
