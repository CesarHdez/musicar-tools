# Prompt para Claude Code

Copia y pega esto como primer mensaje, con los archivos de esta carpeta ya en el repo.

---

Este es un sitio estático de entrenamiento de piano, pensado para publicarse en GitHub Pages (sin backend, sin build). Ya existen dos herramientas funcionando como prototipos independientes en HTML/CSS/JS puro:

- `lectura/index.html` — ejercicio de lectura de partitura. Dibuja una nota en un pentagrama SVG (clave de sol o de fa), el usuario responde tocando en un teclado de piano dibujado en pantalla. Configurable: clave, alteraciones (naturales / sostenidos / bemoles / mezcla), frecuencia de alteraciones, extensión (solo el pentagrama o con líneas adicionales), nombres de nota en español o en letras, sonido on/off.
- `progresion/index.html` — muestra la progresión de acordes de la semana con voicings de mano derecha e izquierda, teclado resaltado, reproducción del ciclo con tempo ajustable, y lista de canciones que usan esa progresión.
- `data/progresiones.json` — banco de progresiones (grados, voicings, canciones) para no tener que inventarlas de cero cada semana.
- `index.html` — landing simple que enlaza ambas herramientas.

## Lo que quiero que hagas ahora

1. **Organiza esto como un proyecto real**: estructura de carpetas limpia, sin dependencias de build (sigue siendo HTML/CSS/JS estático, pensado para GitHub Pages). Si conviene extraer CSS o JS común a archivos compartidos para no duplicar código entre `lectura` y `progresion`, hazlo.

2. **Conecta `progresion/index.html` con `data/progresiones.json`**: hoy la progresión de la semana está harcodeada en el HTML. Debe leer del JSON, y tiene que ser fácil agregar una progresión nueva cada semana (idealmente solo editando el JSON, sin tocar el JS).

3. **Agrega navegación entre las tres páginas** (inicio, lectura, progresión) con un header simple y consistente.

4. **Prepara — pero no actives todavía — la opción de responder con el micrófono en `lectura/`**: detección de tono en el navegador (Web Audio API, algoritmo tipo autocorrelación o YIN) como alternativa al teclado en pantalla, seleccionable por el usuario (un interruptor "responder tocando en pantalla" / "responder con el micrófono"), nunca fijo. Si prefieres dejar esto como una segunda entrega separada, dímelo y lo conversamos antes de construirlo.

5. Mantén la identidad visual actual (fondo oscuro azul-verdoso, acento dorado, tipografías Fraunces + Figtree) — es deliberada, no la reinventes salvo que tengas una razón concreta para cambiarla.

6. Al final, déjame instrucciones cortas de cómo publicar esto en GitHub Pages.

Pregúntame lo que necesites antes de asumir decisiones grandes de estructura.
