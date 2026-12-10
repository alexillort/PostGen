# PostGen 🔥

**Versión web:** https://alexillort.github.io/PostGen/ · **APK:** [Releases](https://github.com/alexillort/PostGen/releases/latest)

App Android para convertir frases en posts tipo Pantone (fondo aleatorio con grano, texto curvo y burbujas de chat con efecto vidrio). Basada en el notebook de Colab *ProyectoPantone*.

## Funciones
- Pega texto: **una frase por línea = un post**. Usa `|` para forzar un salto de línea.
- **Presets de formato**: 4:5, 1:1, 9:16 (Story/Reel), 3:4, 1.91:1, 16:9 · resolución 1×/2×/3× · JPG o PNG.
- **Curvatura** de -60 a 60 (0 = recta), tipo onda o arco, frecuencia ajustable.
- Fondos **aleatorios** por paleta (Pasión, Rosa, Atardecer, Violeta, Océano, Bosque, Noche, Aleatorio o personalizada). Botón 🎲 para cambiar el fondo de uno o de todos.
- Burbujas de chat con desenfoque, tinte, redondez, relleno y colita. Emoji superior, texto "PANTONE #HEX", guion final.
- Fuente propia: carga `Coolvetica.ttf` (u otra) desde el celular; queda guardada.
- **Guardar todo** en Galería (`Pictures/PostGen`), **Compartir todo** (Drive, OneDrive, WhatsApp, etc.) o **ZIP** en `Download/PostGen`.

## Compilar en GitHub
Cada `push` a `main` ejecuta *Actions › Build APK* y publica la APK en **Releases** (descargable directo desde el celular). También se puede lanzar a mano desde *Actions › Build APK › Run workflow*.

Instalar: abrir la APK en Android 10+ y permitir "instalar apps desconocidas".

> La llave de firma `app/postgen.keystore` está en el repo para que cada versión se actualice sobre la anterior. Si el repo es público y te preocupa, cámbiala por un secreto.

## Versión web
La misma app corre en el navegador (celular o PC). Cada push a `main` que toque `app/src/main/assets/` la publica en la rama `gh-pages` (workflow *Web (GitHub Pages)*). En la web, Guardar descarga los archivos y Compartir usa el menú del sistema si el navegador lo permite.

## Estructura
- `app/src/main/assets/` — la app (HTML + Canvas). `render.js` es el motor de render; también se puede abrir `index.html` en Chrome para probar.
- `app/src/main/java/.../MainActivity.kt` — WebView + puente para guardar y compartir.
