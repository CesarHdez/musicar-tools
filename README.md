# Sala Musicar — herramientas de piano

Sitio estático (HTML, CSS y JavaScript puro, sin build ni dependencias) con dos herramientas
de práctica para los estudiantes. Pensado para publicarse en GitHub Pages.

## Las dos herramientas

**`lectura/`** — Aparece una nota en el pentagrama y el estudiante la identifica.
Configurable: clave (sol, fa o alternando), alteraciones y su frecuencia, extensión con o sin
líneas adicionales, nombres en Do-Re-Mi o en letras, etiquetas en las teclas y sonido.

Tiene **dos modos**, que se eligen arriba del pentagrama:

- **Estudio**: sin prisa. La nota se queda hasta que se acierta y el marcador lleva aciertos,
  fallos, racha y segundos por nota.
- **Contrarreloj**: partidas de 1, 2, 3 o 5 minutos. Cada acierto suma 10 puntos, más bonus por
  rapidez (hasta +5) y por racha (hasta +10); cada fallo resta 5, muestra cuál era la nota y pasa
  a la siguiente. Al terminar se ve puntuación, precisión, ritmo en notas por minuto y mejor racha.
  El récord de cada duración se guarda en el navegador.

Encima del piano hay una barra con los controles que se usan mientras se practica:
mover el teclado una octava a un lado u otro, **«Ver la nota»** (que trae a la vista la nota
escrita si el estudiante se ha ido lejos) y el conmutador **«Nombres»**, que muestra u oculta los
nombres escritos sobre las teclas. Ese conmutador y el de Configuración son el mismo ajuste: se
reflejan el uno en el otro.

Debajo está la **guía «qué nota va en cada línea»**, con las dos claves dibujadas y cada nota del
pentagrama etiquetada, más el resumen de las cinco notas de las líneas y las cuatro de los espacios.
Se dibuja con código, no es una imagen: así sigue los nombres que tenga elegidos el estudiante
(Do Re Mi o C D E) y los colores del tema. Incluye dos posiciones fuera del pentagrama por cada
lado, para que se vea que el do central une las dos claves.

Y **dos formas de responder**, con el selector que está justo encima del teclado:

- **En pantalla**: sobre el teclado dibujado.
- **Con el micrófono**: el estudiante toca en su piano real y el navegador reconoce la nota.
  Se puede exigir la octava exacta o ignorarla, y ajustar la sensibilidad según el ruido de la sala.

**`progresion/`** — La progresión de acordes de la semana, con voicings para las dos manos,
teclado resaltado, reproducción del ciclo con tempo ajustable y canciones que la usan.
La progresión **cambia sola cada lunes** y se puede explorar el banco entero desde la propia página.

El botón **«Imprimir o guardar en PDF»** abre la impresión del navegador con una hoja preparada para
papel: la explicación de la progresión, cada acorde dibujado en el teclado con las dos manos y sus
dedos, y las canciones. Sirve para la progresión que esté abierta, sea o no la de la semana, y sale
en claro aunque la página esté en modo oscuro. Las manos se distinguen también por la forma
(círculo y cuadrado), así que se entiende impresa en blanco y negro.

## Estructura

```
index.html                 portada con las dos herramientas
assets/
  css/base.css             identidad visual y componentes comunes
  css/keyboard.css         teclado de piano compartido
  js/theory.js             notas, cifrados, ortografía y cálculo de voicings
  js/keyboard.js           dibujo del teclado
  js/audio.js              sintetizador compartido
  js/nav.js                cabecera y navegación
  js/marca.js              el logo vectorizado, adaptado al tema
  js/store.js              preferencias guardadas en el navegador
lectura/
  index.html  lectura.css  lectura.js
  pitch.js                 detección de tono (autocorrelación normalizada / MPM)
pruebas/
  decisor.js               pruebas de la lógica del micrófono (node pruebas/decisor.js)
progresion/
  index.html  progresion.css  progresion.js
  hoja.css  hoja.js        la hoja para imprimir o guardar en PDF
assets/img/
  logo.png                 el logo de la sala
  logo-respaldo.svg        dibujo de respaldo, por si faltara el logo
data/
  progresiones.json        banco de 50 progresiones
```

## Agregar una progresión nueva

Sólo hay que editar `data/progresiones.json`. **Los voicings no se escriben a mano**: se calculan
a partir de los cifrados, encadenando los acordes por conducción de voces (cada acorde se coloca
en la inversión que menos obliga a mover la mano).

```json
{
  "id": "I-V-vi-IV-A",
  "nombre": "La rueda pop en La",
  "familia": "pop",
  "nivel": "inicial",
  "tonica": "A",
  "modo": "mayor",
  "tonalidad": "La mayor",
  "grados": ["I", "V", "vi", "IV"],
  "acordes": ["A", "E", "F#m", "D"],
  "tip": "Una frase corta que explique qué mirar en esta progresión.",
  "canciones": [
    { "titulo": "…", "artista": "…", "nota": "…" }
  ]
}
```

`grados` y `acordes` deben tener la misma cantidad de elementos. Los cifrados admiten
mayores, menores, `7`, `maj7`, `m7`, `m7b5`, `dim`, `dim7`, `aug`, `sus2`, `sus4`, `6`, `m6`,
`9`, `maj9`, `m9`, `11`, `13`, `add9`, `7sus4` y acordes con bajo distinto (`G/B`).

Si alguna vez quieres fijar un voicing concreto en vez de dejar que lo calcule, añade `voicings`
con un objeto por acorde:

```json
"voicings": [
  { "izq": ["C3"], "der": ["E4", "G4", "C5"] }
]
```

### Cómo se elige la progresión de la semana

El banco se baraja con una semilla determinista y se recorre una progresión por semana,
cambiando los lunes. **No se repite ninguna hasta agotar las 50**, ni se repite la de la semana
anterior al empezar un ciclo nuevo. La cuenta arranca en la fecha de `ancla_semana`.
Añadir progresiones nuevas al banco reordena la rotación futura, que es justo lo deseable.

Para abrir una progresión concreta directamente: `progresion/?p=<id>`.

## Publicar en GitHub Pages

El sitio ya está publicado en **https://CesarHdez.github.io/musicar-tools/**. A partir de aquí,
**cada `git push` a `main` actualiza la web sola** en un par de minutos. No hay que tocar nada más:

```bash
git add . && git commit -m "Lo que hayas cambiado" && git push
```

GitHub Pages sirve por HTTPS, que es justo lo que necesita el micrófono para funcionar.

### Cómo se dejó montado (por si hay que rehacerlo)

El repositorio es **público**: en las cuentas gratuitas de GitHub, Pages sólo funciona con repos
públicos. El código se ve, pero el sitio no tiene backend ni datos de nadie, así que no hay nada
que ocultar.

1. Crear el repo y subirlo:

```bash
git init -b main && git add . && git commit -m "Herramientas de la Sala Musicar"
gh repo create musicar-tools --public --source=. --push
```

2. Activar Pages sirviendo la rama `main` desde la raíz:

```bash
gh api -X POST repos/CesarHdez/musicar-tools/pages -f "source[branch]=main" -f "source[path]=/"
```

   Lo mismo desde la web: **Settings → Pages → Build and deployment**, en *Source* elegir
   **Deploy from a branch**, rama `main` y carpeta `/ (root)`.

3. Ver el estado del despliegue:

```bash
gh api repos/CesarHdez/musicar-tools/pages --jq '.status, .html_url'
```

**El archivo `.nojekyll` de la raíz no se puede borrar.** Sin él, GitHub Pages pasa el sitio por
Jekyll, que ignora cualquier carpeta o archivo que empiece por guión bajo. Está vacío a propósito:
lo único que importa es que exista.

Todas las rutas del sitio son **relativas** (`./assets/…`, `../data/…`), nunca absolutas. Por eso
funciona igual servido desde la raíz de un dominio que desde una subcarpeta como
`/musicar-tools/`. Si alguna vez añades un enlace, mantenlo relativo o el sitio se romperá en Pages
aunque en local se vea bien.

## Probar en local

La herramienta de progresión lee `data/progresiones.json` con `fetch`, así que **abrir el archivo
con doble clic no funciona**: el navegador bloquea la lectura. Levanta un servidor en la carpeta:

```bash
python -m http.server 8000
```

Y abre `http://localhost:8000`. El micrófono también funciona en `localhost`.

## Notas de implementación

**Las claves se colocan midiendo su tinta.** Los glifos Unicode de música no siguen la convención
SMuFL de anclar el dibujo sobre su línea de referencia, así que colocarlos por la línea base del
texto deja la clave de fa flotando por encima del pentagrama. `lectura.js` mide una vez sobre un
canvas la tinta real del glifo y lo coloca por ella, de modo que la clave de sol cruza la línea de
Sol y la de fa cruza la línea de Fa con cualquier fuente que acabe usando el navegador.

**El piano es sintetizado, no grabado.** `assets/js/audio.js` arma cada nota con síntesis
aditiva: parciales inarmónicos (una cuerda real es rígida y estira los armónicos), cada parcial
apagándose más rápido cuanto más agudo es, un golpe de martillo de ruido filtrado de 55 ms, un
filtro que se cierra mientras la nota decae, y duraciones que van de 7 s en el grave a 0,65 s en
el sobreagudo. No hay samples, así que el sitio sigue pesando lo mismo.

**El teclado de lectura es un piano completo**: las 88 teclas, de La0 a Do8. El ejercicio sólo
pide notas del registro del pentagrama, pero el estudiante puede recorrer el instrumento entero
con los controles de octava. Al cambiar de clave el teclado se abre centrado en el registro que
toca (Mi2–Fa3 en clave de fa, La3–Si4 en clave de sol) y cada nota nueva se trae sola a la vista;
el botón «Ver la nota» vuelve a ella si el estudiante se ha ido lejos. Pulsar la nota correcta en
la octava equivocada avisa de eso concretamente, en vez de decir sólo que está mal.

Las teclas reparten el ancho disponible hasta un mínimo de 34 px, el tamaño por debajo del cual
dejan de ser cómodas de pulsar. En pantallas de más de 840 px el teclado se sale de la columna
de texto para que se vean más octavas de una vez.

**Cómo decide el micrófono que hay una nota nueva.** Ésta es la parte delicada de todo el
proyecto. Escuchar un piano real no es un problema de medir la frecuencia, sino de saber *cuándo*
empieza una nota: una cuerda decae durante segundos y una sala nunca queda en silencio de verdad,
así que esperar un hueco de silencio entre notas no funciona. Lo que sí marca una nota nueva es el
**ataque**, el salto brusco de energía del martillo. El detector se «arma» con un ataque o con un
silencio y dispara cuando varias ventanas de análisis coinciden en la misma nota por mayoría. Una
nota distinta dispara aunque no haya ataque (tocar ligado); la misma nota repetida necesita un
ataque nuevo. Al arrancar mide el ruido de la sala durante 800 ms para fijar su propio umbral, en
vez de usar uno fijo que sirve en una sala y no en otra.

Dos detalles que costaron encontrar y que conviene no deshacer:

- Tras acertar o fallar **no se rearma sin más**. La nota recién consumida sigue sonando varios
  segundos, así que rearmar a secas la volvía a dar por buena una y otra vez: una sola tecla llegaba
  a contarse veintitrés veces. Lo que se hace es olvidar el historial y esperar a un golpe nuevo, un
  silencio o una nota distinta.
- El detector de ataque tiene un **periodo refractario** de 120 ms. Sin él, la media móvil tarda
  unas ventanas en alcanzar el nivel nuevo y el mismo golpe se detecta tres o cuatro veces seguidas,
  borrando el historial cada vez e impidiendo que llegue a juntarse la mayoría.

**Con el micrófono abierto, el teclado en pantalla se calla.** La cancelación de eco del navegador
va apagada a propósito (destroza la afinación y el sostenido), así que el altavoz se oiría a sí
mismo y la aplicación se respondería sola.

**La lógica de decisión está separada del micrófono** (`crearDecisor` en `lectura/pitch.js`) para
poder probarla sin audio ni temporizadores. Las pruebas se ejecutan con:

```bash
node pruebas/decisor.js
```

Cubren siete casos: notas encadenadas sin silencio, la misma nota repetida, una nota sostenida que
no debe dispararse dos veces, el reintento tras fallar, el ruido de sala solo, una sala ruidosa y el
descarte de lecturas sueltas erróneas.

**La detección de tono no usa `requestAnimationFrame`.** Va con temporizador propio para seguir
escuchando aunque la pestaña deje de dibujar.

## Diseño: color y tipografía

### Modo claro y modo oscuro

El sitio tiene los dos, con un botón en la cabecera que rota entre **automático → claro → oscuro**.
En automático sigue la preferencia del sistema y reacciona en vivo si el sistema cambia. La elección
se guarda en el navegador del estudiante.

Un script de cinco líneas en el `<head>` de cada página fija el tema **antes del primer pintado**,
para que no haya un fogonazo del tema contrario al cargar.

**Todo el color vive en dos bloques de tokens al principio de `assets/css/base.css`** (`:root` para
claro, `[data-tema="oscuro"]` para oscuro). Fuera de esos dos bloques no hay ni un color literal en
todo el proyecto, así que retocar la paleta es editar un sitio y nada más.

La paleta sale del logo: neutros **cálidos** (casi negro con matiz cálido, marfil `#F2EDE2` que es
literalmente el del círculo del logo) en vez del azul-verdoso anterior, que peleaba con la marca.
El acento es un **índigo tinta**, elegido por tres razones: es complementario del marfil, así la
monocromía cálida se lee como decisión y no como ausencia de color; llega a contraste AA en modo
claro sin volverse marrón (el latón dorado anterior no podía, tenía que bajar tanto que dejaba de
leerse como oro); y remite a la tinta de una partitura manuscrita.

Todos los pares de texto y fondo cumplen **WCAG 2.1 AA** en ambos modos, con los ratios calculados,
no estimados. El texto principal va muy por encima (15,7:1 en claro, 16:1 en oscuro).

### Detalles que no son evidentes

**Las manos son azul y naranja, no oro y verde.** El par anterior (oro contra jade) caía justo en la
franja amarillo-verde donde se concentra la confusión de color: bajo deuteranopía los dos se veían
como dos amarillos casi idénticos. El par azul/naranja del conjunto Okabe-Ito los separa nítidamente
en las tres deficiencias más comunes. Además ambos superan 3:1 contra la tecla blanca **y** contra la
negra, así que basta un color por mano en vez de cuatro reglas CSS.

**Acierto y fallo llevan un glifo ✓ / ✗**, no sólo color. El color nunca puede ser la única señal
(WCAG 1.4.1), y así el teclado sigue siendo legible en acromatopsia o impreso en blanco y negro.

**Los rellenos del teclado no cambian con el tema.** El teclado es el mismo objeto físico siempre;
`--acierto` y `--error` son colores de *texto sobre la página* y sí cambian, pero `--tecla-acierto`
y `--tecla-error` son rellenos sobre una tecla y se quedan fijos.

**El pentagrama es siempre papel claro con tinta oscura**, también en modo oscuro: una partitura en
negativo no se lee, porque el lector reconoce patrones de tinta sobre papel. Para que ese rectángulo
claro no sea un faro sobre la página oscura, el papel baja de luminosidad sin cambiar de tono y va
envuelto en un marco intermedio, de forma que el ojo sube en dos escalones en vez de uno.

**La pauta y la figura llevan dos tintas distintas.** Cinco líneas de 1 px a pleno contraste vibran,
así que las líneas van en `--tinta-pauta` y las cabezas de nota, plicas y claves en `--tinta`.

### Tipografía

**Montserrat** para todo, como única familia. La jerarquía se construye con peso, tamaño, tracking y
caja en vez de con una segunda familia; el recurso más fuerte es **invertir el signo del tracking**
(los títulos cerrados, las etiquetas en mayúsculas abiertas), que es lo que hace el eco del logo.

Tres decisiones que vienen de medir el archivo real de la fuente:

- **Sin itálicas.** La URL con itálicas descarga un segundo archivo: 77,6 KB en vez de 38 KB. La
  itálica de Montserrat es casi una romana inclinada y aporta muy poco contraste. El énfasis se hace
  subiendo de peso. Recortar el rango de pesos, en cambio, no ahorra ni un byte: Google sirve la
  fuente variable entera igual, así que se pide `100..900` y se usan pesos intermedios con libertad.
- **Pesos mínimos por tamaño.** Por debajo de 1 px de asta el antialiasing convierte el trazo en una
  mancha gris. De ahí salen los suelos: 600 a 11 px, 500 a 12–13 px, 450 a 14–15 px. El peso 450 sólo
  es posible por ser fuente variable, y es el que sostiene el texto secundario.
- **Cifras tabulares.** Las cifras de Montserrat son proporcionales por defecto y con una varianza
  enorme: el «1» mide un 45 % menos que el «4». Por eso bailaban el reloj y el marcador. Con
  `tabular-nums` los dígitos miden todos igual en los nueve pesos.

Si algún día quieres cambiar de tipografía: es la variable `--fuente` en `assets/css/base.css` y el
enlace `<link>` de las tres páginas.

### El logo

El logo de la sala está en `assets/img/logo.png` y se usa en la cabecera de las tres pantallas
(a 34 px), en grande en la portada (a 112 px) y como icono de pestaña. La web lo busca sola al
cargar: no hay nada que configurar.

**Para cambiarlo basta con sustituir el archivo**, conservando el nombre. Si algún día tienes el
logo en vectorial, guárdalo como `assets/img/logo.svg`: si existen los dos, gana el `.svg` y se ve
nítido a cualquier tamaño.

El actual mide 150x150 px porque salió de una captura de pantalla. Se ve bien en la cabecera, pero
si aparece el original en mejor resolución merece la pena cambiarlo: en la portada se muestra a
112 px, y en pantallas retina eso pide unos 224 px reales. El fondo de fuera del círculo se dejó
transparente, así que el disco se ve limpio tanto en modo claro como en oscuro.

`assets/img/logo-respaldo.svg` es un dibujo aproximado hecho a mano que sólo entraría si se borrara
el logo, para que el sitio no quedase sin marca. Ahora mismo no se ve en ninguna parte.

## Privacidad

El audio del micrófono se analiza dentro del navegador y no se envía ni se graba en ningún sitio.
El sitio no tiene backend ni recoge datos; las preferencias de la herramienta de lectura se
guardan sólo en el navegador del estudiante.
