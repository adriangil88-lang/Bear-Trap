# Bear Trap digital

Versión digital de *Bear Trap* (guerra soviético-afgana, GMT) para móvil, tablet y PC: vista 3D, IA de 3 niveles que aprende de sus partidas, sin conexión.

## Jugar
- **En línea (GitHub Pages):** abre el sitio publicado en Pages (rama `main`, raíz). La primera visita guarda el juego y los PDF en el dispositivo (service worker) y a partir de ahí **funciona sin conexión**. En iPhone/iPad: Compartir → *Añadir a pantalla de inicio*; en escritorio (Chrome/Edge): icono *Instalar* de la barra de direcciones.
- **Actualización automática:** cada `node release.js` + `git push` publica una versión nueva (`version.json` y `sw.js` llevan un identificador nuevo). La app instalada la detecta al abrirla, al volver a ella y cada 30 min, y muestra «Hay una versión nueva» con el botón *Actualizar* (la partida se guarda sola). Nunca se actualiza a mitad de una decisión sin avisar.
- **Sin servidor:** descarga `index.html` (calidad adecuada, ~22 MB) o `BearTrap_max.html` (PDFs originales, ~26 MB) y ábrelo directamente en el navegador. Es un único archivo que no necesita Internet.

## Funciones
Menú principal con carátula (fichas del juego girando sobre el tablero) y estilo acogedor con opciones plegadas, en vertical y horizontal. Tres niveles de IA con autoaprendizaje (y botón para entrenarla entre partidas), deshacer en tu turno, repetición del turno del rival a ×½/×1, cámara guiada, huellas del rival, guardado automático y 3 ranuras, **dos jugadores en el mismo dispositivo** (cortina «Pasa el dispositivo»), **dos jugadores a distancia por código/enlace** (cada turno os pasáis un código; funciona sin servidor) y **partida del día** (mismo reparto para todos), reglamento/playbook/ayuda en PDF con buscador, modo horizontal, ajustes de accesibilidad, sonido y ahorro de batería.

## Límites conocidos
- No hay servidor: el juego a distancia es por intercambio de códigos y es **de confianza** (el código contiene todas las decisiones y cada dispositivo conoce toda la partida; no hay información oculta real). En mismo dispositivo no se puede deshacer.
- GitHub Pages **no permite restringir el acceso**: quien tenga la URL puede abrirla. El repositorio privado no oculta el sitio publicado.
- El nivel difícil de la IA está sin equilibrar (en IA contra IA los soviéticos ganan muy poco).
- Probado en Chrome de escritorio con render por software; no en dispositivos reales. La vibración no existe en Safari/iPhone.

## Desarrollo
```
npm install            # esbuild y pdfjs-dist
node build.js          # requiere assets/ y pdf_src/ (no incluidos) -> dist/BearTrap.html
node release.js        # compila (Pages, offline, máx. calidad), estampa la versión y copia al repositorio
node remote_test.js    # juego a distancia: ambos dispositivos acaban en la misma partida
node test.js && node rules_test.js && node undo_test.js && node save_test.js && node cov/run.js
```
`src/` es el motor de reglas; `ui/` la interfaz (Three.js). `assets/` (imágenes del mod) y `pdf_src/` (reglamento, playbook, ayuda) **no están en el repositorio**: los HTML ya compilados los incluyen embebidos.

## Aviso legal
Bear Trap es un juego de GMT Games. Este proyecto es una adaptación no oficial para uso personal; el HTML compilado incluye arte del mod y los PDF de reglas de sus propietarios. Si el repositorio es público, valora hacerlo privado.
