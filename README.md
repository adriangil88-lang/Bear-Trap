# Bear Trap digital

Versión digital de *Bear Trap* (guerra soviético-afgana, GMT) para móvil, tablet y PC: vista 3D, IA de 3 niveles que aprende de sus partidas, sin conexión.

## Jugar
- **En línea (GitHub Pages):** abre `index.html` publicado en Pages. La primera visita guarda el juego en el dispositivo (service worker) y a partir de ahí **funciona sin conexión**. En iPhone/iPad: Compartir → *Añadir a pantalla de inicio*.
- **Sin servidor:** descarga `index.html` (calidad adecuada, ~22 MB) o `BearTrap_max.html` (PDFs originales, ~26 MB) y ábrelo directamente en el navegador. Es un único archivo que no necesita Internet.

## Funciones
Tres niveles de IA con autoaprendizaje (y botón para entrenarla entre partidas), deshacer en tu turno, repetición del turno del rival a ×½/×1, cámara guiada, huellas del rival, guardado automático y 3 ranuras, reglamento/playbook/ayuda en PDF con buscador, modo horizontal, ajustes de accesibilidad, sonido y ahorro de batería.

## Límites conocidos
- No hay modo online ni de dos jugadores.
- El nivel difícil de la IA está sin equilibrar (en IA contra IA los soviéticos ganan muy poco).
- Probado en Chrome de escritorio con render por software; no en dispositivos reales. La vibración no existe en Safari/iPhone.

## Desarrollo
```
npm install            # esbuild y pdfjs-dist
node build.js          # requiere assets/ y pdf_src/ (no incluidos) -> dist/BearTrap.html
node test.js && node rules_test.js && node undo_test.js && node save_test.js && node cov/run.js
```
`src/` es el motor de reglas; `ui/` la interfaz (Three.js). `assets/` (imágenes del mod) y `pdf_src/` (reglamento, playbook, ayuda) **no están en el repositorio**: los HTML ya compilados los incluyen embebidos.

## Aviso legal
Bear Trap es un juego de GMT Games. Este proyecto es una adaptación no oficial para uso personal; el HTML compilado incluye arte del mod y los PDF de reglas de sus propietarios. Si el repositorio es público, valora hacerlo privado.
