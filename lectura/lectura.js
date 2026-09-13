/* lectura.js — entrenador de lectura de pentagrama.
   Dos modos (estudio y contrarreloj) y dos formas de responder (pantalla o micrófono). */
(function () {
  "use strict";

  var LETRAS = ["C", "D", "E", "F", "G", "A", "B"];
  var LATIN = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };
  var SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var PUEDE_SOSTENIDO = ["C", "D", "F", "G", "A"];
  var PUEDE_BEMOL = ["D", "E", "G", "A", "B"];

  var POR_DEFECTO = {
    modo: "estudio", duracion: 60,
    entrada: "pantalla", octava: "si", sensibilidad: "media",
    clef: "treble", acc: "none", dens: 0.3, range: "lines",
    names: "latin", labels: "on", sound: "on"
  };

  // umbralRuido es sólo un suelo mínimo: el de verdad lo mide el detector
  // escuchando la sala al arrancar.
  var SENSIBILIDAD = {
    alta: { claridadMinima: 0.45, umbralRuido: 0.005, framesEstables: 2 },
    media: { claridadMinima: 0.55, umbralRuido: 0.010, framesEstables: 3 },
    baja: { claridadMinima: 0.68, umbralRuido: 0.020, framesEstables: 4 }
  };

  var cfg = Object.assign({}, POR_DEFECTO, window.Prefs.leer("lectura.cfg", {}));
  var stats = { hit: 0, miss: 0, streak: 0, tiempos: [], t0: 0 };
  var actual = null, teclado = null, construidoPara = "", bloqueado = false;
  var detector = null;

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- notas ---------- */

  function paso(letra, octava) { return octava * 7 + LETRAS.indexOf(letra); }
  function midiDe(letra, octava, alter) { return 12 * (octava + 1) + SEMI[letra] + (alter || 0); }

  function nombreDe(letra, alter) {
    var base = cfg.names === "latin" ? LATIN[letra] : letra;
    return base + (alter === 1 ? "♯" : alter === -1 ? "♭" : "");
  }

  // `linea` es el índice de línea del pentagrama (0 = la de abajo) sobre la que
  // se ancla la clave: la de sol nace en la línea de Sol, la de fa en la de Fa.
  var CLAVES = {
    treble: { fondo: paso("E", 4), glifo: "𝄞", linea: 1, etiqueta: "clave de sol" },
    bass: { fondo: paso("G", 2), glifo: "𝄢", linea: 3, etiqueta: "clave de fa" }
  };

  // Fracción de la altura del dibujo de la clave que queda POR ENCIMA de su línea
  // de referencia. Sale de las proporciones de grabado musical estándar.
  var ANCLA = { treble: 0.625, bass: 0.25 };

  var FUENTE_MUSICA = '"Noto Music","Bravura","Apple Symbols","Segoe UI Symbol",serif';

  function limites(clave) {
    var f = CLAVES[clave].fondo;
    return cfg.range === "lines" ? [f, f + 8] : [f - 4, f + 12];
  }

  function repertorio(clave) {
    var r = limites(clave), out = [];
    for (var s = r[0]; s <= r[1]; s++) {
      var o = Math.floor(s / 7);
      out.push({ letra: LETRAS[s - o * 7], octava: o });
    }
    return out;
  }

  /* ---------- pentagrama ---------- */

  var SVG = $("staff"), NS = "http://www.w3.org/2000/svg";
  var HUECO = 16, Y_BASE = 128, X_NOTA = 272;

  // Los colores del pentagrama salen del tema, no están escritos a mano aquí.
  // Son dos niveles a propósito: cinco líneas de 1 px a pleno contraste vibran,
  // así que la pauta va más suave y la tinta fuerte se reserva a la figura.
  function token(nombre, respaldo) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(nombre);
    return (v || "").trim() || respaldo;
  }
  var TINTA = token("--tinta", "#1A1712");
  var PAUTA = token("--tinta-pauta", "#4A4238");

  function el(tag, atributos, texto) {
    var n = document.createElementNS(NS, tag);
    for (var k in atributos) n.setAttribute(k, atributos[k]);
    if (texto != null) n.textContent = texto;
    return n;
  }

  function yDe(nota, clave) {
    return Y_BASE - (paso(nota.letra, nota.octava) - CLAVES[clave].fondo) * (HUECO / 2);
  }

  /* Calibración de las claves.
     Los glifos Unicode de música no siguen la convención SMuFL de anclar el dibujo
     en su línea de referencia: si se colocan por la línea base del texto, la clave
     de fa acaba flotando por encima del pentagrama. Se mide una vez la tinta real
     del glifo sobre un canvas y se coloca por ella, así queda bien con cualquier
     fuente que termine usando el navegador. */
  var CALIBRE = {};

  function calibrarClaves() {
    try {
      var fs = 4 * HUECO;
      var cv = document.createElement("canvas");
      cv.width = 5 * fs; cv.height = 6 * fs;
      var c = cv.getContext("2d");
      var base = Math.round(cv.height * 0.72), x = Math.round(cv.width * 0.3);

      Object.keys(CLAVES).forEach(function (k) {
        c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height);
        c.fillStyle = "#000";
        c.font = fs + "px " + FUENTE_MUSICA;
        c.textAlign = "left";
        c.textBaseline = "alphabetic";
        c.fillText(CLAVES[k].glifo, x, base);

        var d = c.getImageData(0, 0, cv.width, cv.height).data;
        var arriba = -1, abajo = -1;
        for (var y = 0; y < cv.height; y++) {
          for (var xx = 0; xx < cv.width; xx++) {
            if (d[(y * cv.width + xx) * 4] < 128) {
              if (arriba < 0) arriba = y;
              abajo = y;
              break;
            }
          }
        }
        if (abajo > arriba && arriba >= 0) {
          CALIBRE[k] = { sobreBase: base - arriba, alto: abajo - arriba };
        }
      });
    } catch (e) { /* sin canvas se usa la colocación por línea base */ }
  }

  function yDeClave(clave) {
    var c = CLAVES[clave];
    var lineaRef = Y_BASE - c.linea * HUECO;
    var cal = CALIBRE[clave];
    if (!cal) return lineaRef;
    return (lineaRef - ANCLA[clave] * cal.alto) + cal.sobreBase;
  }

  function dibujar(nota, clave) {
    while (SVG.firstChild) SVG.removeChild(SVG.firstChild);
    var c = CLAVES[clave], i;

    for (i = 0; i < 5; i++) {
      SVG.appendChild(el("line", {
        x1: 22, x2: 378, y1: Y_BASE - i * HUECO, y2: Y_BASE - i * HUECO,
        stroke: PAUTA, "stroke-width": 1.4
      }));
    }

    SVG.appendChild(el("text", {
      x: 54, y: yDeClave(clave),
      "font-family": FUENTE_MUSICA,
      "font-size": 4 * HUECO, fill: TINTA, "text-anchor": "middle"
    }, c.glifo));

    if (!nota) return;

    var y = yDe(nota, clave), techo = Y_BASE - 4 * HUECO, k, ly;

    for (k = 1; k <= 4; k++) {
      ly = Y_BASE + k * HUECO;
      if (y >= ly - 1) SVG.appendChild(el("line", { x1: X_NOTA - 24, x2: X_NOTA + 24, y1: ly, y2: ly, stroke: PAUTA, "stroke-width": 1.4 }));
    }
    for (k = 1; k <= 4; k++) {
      ly = techo - k * HUECO;
      if (y <= ly + 1) SVG.appendChild(el("line", { x1: X_NOTA - 24, x2: X_NOTA + 24, y1: ly, y2: ly, stroke: PAUTA, "stroke-width": 1.4 }));
    }

    SVG.appendChild(el("ellipse", {
      cx: X_NOTA, cy: y, rx: 11, ry: 8.2, fill: TINTA,
      transform: "rotate(-16 " + X_NOTA + " " + y + ")"
    }));

    var arriba = y > Y_BASE - 2 * HUECO;
    SVG.appendChild(el("line", {
      x1: arriba ? X_NOTA + 10 : X_NOTA - 10, x2: arriba ? X_NOTA + 10 : X_NOTA - 10,
      y1: y, y2: arriba ? y - 58 : y + 58, stroke: TINTA, "stroke-width": 2.4
    }));

    if (nota.alter) {
      SVG.appendChild(el("text", {
        x: X_NOTA - 32, y: y, "font-size": 38, fill: TINTA,
        "font-family": FUENTE_MUSICA,
        "text-anchor": "middle", "dominant-baseline": "central"
      }, nota.alter === 1 ? "♯" : "♭"));
    }
  }


  /* ---------- guía: qué nota va en cada línea y en cada espacio ----------
     Se dibuja aquí en vez de usar una imagen para que siga los nombres que el
     estudiante tenga elegidos (Do Re Mi o C D E) y los colores del tema. */

  var GUIA = { hueco: 14, base: 108, x0: 104, dx: 27 };

  function dibujarGuia(svg, clave) {
    if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    var c = CLAVES[clave], g = GUIA, i, k;
    var fondo = c.fondo;
    var desde = fondo - 2, hasta = fondo + 10;   // dos pasos fuera por cada lado
    var ancho = g.x0 + (hasta - desde) * g.dx + 24;

    for (i = 0; i < 5; i++) {
      svg.appendChild(el("line", {
        x1: 16, x2: ancho, y1: g.base - i * g.hueco, y2: g.base - i * g.hueco,
        stroke: PAUTA, "stroke-width": 1.2
      }));
    }

    // la clave, colocada por la misma calibración que usa el ejercicio
    var cal = CALIBRE[clave];
    var lineaRef = g.base - c.linea * g.hueco;
    var tam = 4 * g.hueco;
    var yClave = cal
      ? (lineaRef - ANCLA[clave] * (cal.alto * tam / (4 * HUECO))) + cal.sobreBase * tam / (4 * HUECO)
      : lineaRef;
    svg.appendChild(el("text", {
      x: 52, y: yClave, "font-family": FUENTE_MUSICA,
      "font-size": tam, fill: TINTA, "text-anchor": "middle"
    }, c.glifo));

    for (var paso = desde; paso <= hasta; paso++) {
      var x = g.x0 + (paso - desde) * g.dx;
      var y = g.base - (paso - fondo) * (g.hueco / 2);
      var fuera = paso < fondo || paso > fondo + 8;
      var color = fuera ? PAUTA : TINTA;

      // líneas adicionales para las notas que caen fuera del pentagrama
      if (paso < fondo) {
        for (k = 1; k <= 2; k++) {
          var ly = g.base + k * g.hueco;
          if (y >= ly - 1) svg.appendChild(el("line", { x1: x - 11, x2: x + 11, y1: ly, y2: ly, stroke: PAUTA, "stroke-width": 1.2 }));
        }
      } else if (paso > fondo + 8) {
        for (k = 1; k <= 2; k++) {
          var ty = g.base - 4 * g.hueco - k * g.hueco;
          if (y <= ty + 1) svg.appendChild(el("line", { x1: x - 11, x2: x + 11, y1: ty, y2: ty, stroke: PAUTA, "stroke-width": 1.2 }));
        }
      }

      svg.appendChild(el("ellipse", {
        cx: x, cy: y, rx: 7.5, ry: 5.6, fill: color,
        transform: "rotate(-16 " + x + " " + y + ")"
      }));

      var o = Math.floor(paso / 7);
      var letra = LETRAS[((paso % 7) + 7) % 7];
      svg.appendChild(el("text", {
        x: x, y: g.base + 44, "font-size": 12, fill: color,
        "font-family": "inherit", "font-weight": (paso - fondo) % 2 === 0 ? 700 : 500,
        "text-anchor": "middle"
      }, nombreDe(letra, 0)));
      svg.appendChild(el("text", {
        x: x, y: g.base + 57, "font-size": 9, fill: PAUTA,
        "font-family": "inherit", "text-anchor": "middle"
      }, String(o)));
    }
  }

  function nombresDe(pasos) {
    return pasos.map(function (paso) {
      var o = Math.floor(paso / 7);
      return nombreDe(LETRAS[((paso % 7) + 7) % 7], 0) + o;
    }).join(" · ");
  }

  function pintarGuia() {
    [["treble", "guiaSol", "guiaSolLineas", "guiaSolEspacios"],
     ["bass", "guiaFa", "guiaFaLineas", "guiaFaEspacios"]].forEach(function (t) {
      var clave = t[0], fondo = CLAVES[clave].fondo;
      dibujarGuia($(t[1]), clave);
      var lineas = [0, 2, 4, 6, 8].map(function (d) { return fondo + d; });
      var espacios = [1, 3, 5, 7].map(function (d) { return fondo + d; });
      $(t[2]).textContent = nombresDe(lineas);
      $(t[3]).textContent = nombresDe(espacios);
    });
  }

  /* ---------- teclado ---------- */

  // El teclado es un piano entero, las 88 teclas de La0 a Do8. El ejercicio sólo
  // pide notas de su registro, pero el estudiante puede recorrer el piano completo.
  var PIANO_DESDE = 21, PIANO_HASTA = 108;

  // Centro del registro del ejercicio, para abrir el teclado mirando ahí.
  function centroDelEjercicio(clave) {
    var r = limites(clave), medio = Math.round((r[0] + r[1]) / 2);
    var o = Math.floor(medio / 7);
    return midiDe(LETRAS[((medio % 7) + 7) % 7], o, 0);
  }

  function construirTeclado(clave) {
    teclado = window.Teclado.crear($("kb"), {
      desde: PIANO_DESDE, hasta: PIANO_HASTA,
      anchoBlanca: 46,      // ancho cómodo en pantalla grande
      anchoMinimo: 34,      // por debajo de esto la tecla ya no se deja pulsar bien
      ajustar: true,
      alto: 154,
      etiquetas: cfg.labels === "on" ? "todas" : "ninguna",
      idioma: cfg.names === "latin" ? "latin" : "letras",
      bemoles: cfg.acc === "flat",
      interactivo: true,
      alTocar: alTocarTecla
    });

    if (cfg.acc === "none") {
      teclado.silenciar(function (m) { return !window.Teclado.esBlanca(m); });
    }

    teclado.alDesplazar(actualizarNav);
    teclado.centrarEn(centroDelEjercicio(clave), true);
    actualizarNav();
  }

  /* ---------- navegación por octavas ----------
     Si el registro no cabe en la pantalla, el estudiante necesita poder moverlo
     él mismo: en un móvil sólo se ven unas siete teclas. */

  function actualizarNav() {
    var nav = $("kbNav");
    if (!teclado) return;
    var desborda = teclado.desbordado();
    nav.classList.toggle("oculto", !desborda);
    if (!desborda) return;

    var visibles = teclado.visibles();
    if (visibles.length) {
      var idioma = cfg.names === "latin" ? "latin" : "letras";
      var bemoles = cfg.acc === "flat";
      $("octEtq").textContent =
        window.Teoria.nombreNota(visibles[0], { idioma: idioma, bemoles: bemoles }) + " – " +
        window.Teoria.nombreNota(visibles[visibles.length - 1], { idioma: idioma, bemoles: bemoles });
    }

    var caja = $("kb").parentElement;
    var max = $("kb").scrollWidth - caja.clientWidth;
    $("octMenos").disabled = caja.scrollLeft <= 1;
    $("octMas").disabled = caja.scrollLeft >= max - 1;

    // ¿la nota escrita está fuera de lo que se ve ahora mismo?
    var fuera = false;
    if (actual) {
      var el = teclado.el(actual.midi);
      if (el) {
        var izq = el.offsetLeft, der = izq + el.offsetWidth;
        fuera = izq < caja.scrollLeft || der > caja.scrollLeft + caja.clientWidth;
      }
    }
    $("octVer").classList.toggle("oculto", !fuera);
  }

  function reconstruirTeclado() {
    if (!actual) return;
    construirTeclado(actual.clave);
    construidoPara = [actual.clave, cfg.range, cfg.acc, cfg.names, cfg.labels].join("|");
    teclado.centrarEn(actual.midi, true);
    actualizarNav();
  }

  function alTocarTecla(midi, elemento) {
    sonar(midi);
    if (cfg.entrada !== "pantalla" || !actual || bloqueado) return;
    evaluar(midi, elemento);
  }

  function sonar(midi) {
    if (cfg.sound === "off") return;
    // Con el micrófono abierto, el altavoz se oye a sí mismo: el navegador tiene
    // la cancelación de eco apagada a propósito (destroza la afinación), así que
    // el teclado en pantalla se calla mientras se está escuchando la sala.
    if (detector && detector.activo()) return;
    window.Audio2.nota(midi, { duracion: 1.05, volumen: 0.2 });
  }

  /* ---------- partida contrarreloj ---------- */

  var juego = {
    activo: false, restante: 0, puntos: 0,
    aciertos: 0, fallos: 0, mejorRacha: 0, timer: null, fin: 0
  };

  function claveRecord() { return "lectura.record." + cfg.duracion; }

  function pintarRecord() {
    var r = window.Prefs.leer(claveRecord(), null);
    var mins = cfg.duracion / 60;
    $("record").innerHTML = r
      ? "Récord de " + mins + " min: <b>" + r + "</b> puntos"
      : "Sin récord de " + mins + " min todavía";
  }

  function formatoReloj(seg) {
    var m = Math.floor(seg / 60), s = Math.floor(seg % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function empezarPartida() {
    juego.activo = true;
    juego.puntos = 0; juego.aciertos = 0; juego.fallos = 0; juego.mejorRacha = 0;
    juego.restante = cfg.duracion;
    juego.fin = Date.now() + cfg.duracion * 1000;
    stats = { hit: 0, miss: 0, streak: 0, tiempos: [], t0: Date.now() };

    $("resultado").classList.add("oculto");
    $("juegoConfig").classList.add("oculto");
    $("juegoVivo").classList.remove("oculto");
    $("accionesEstudio").classList.add("oculto");
    pintarJuego();
    pintar();
    siguienteNota();

    clearInterval(juego.timer);
    juego.timer = setInterval(function () {
      juego.restante = Math.max(0, (juego.fin - Date.now()) / 1000);
      pintarJuego();
      if (juego.restante <= 0) terminarPartida();
    }, 200);
  }

  function terminarPartida() {
    clearInterval(juego.timer);
    juego.timer = null;
    juego.activo = false;
    bloqueado = true;

    $("juegoVivo").classList.add("oculto");
    $("juegoConfig").classList.remove("oculto");

    var total = juego.aciertos + juego.fallos;
    var minutos = cfg.duracion / 60;
    $("resPuntos").textContent = juego.puntos;
    $("resAciertos").textContent = juego.aciertos;
    $("resFallos").textContent = juego.fallos;
    $("resPrecision").textContent = total ? Math.round((juego.aciertos / total) * 100) + " %" : "—";
    $("resRitmo").textContent = (juego.aciertos / minutos).toFixed(1) + " notas/min";
    $("resRacha").textContent = juego.mejorRacha;

    var previo = window.Prefs.leer(claveRecord(), 0);
    var esRecord = juego.puntos > previo;
    if (esRecord) window.Prefs.guardar(claveRecord(), juego.puntos);
    $("resRecord").classList.toggle("oculto", !esRecord);
    $("resTitulo").textContent = esRecord ? "¡Récord nuevo!" : "Se acabó el tiempo";

    pintarRecord();
    $("resultado").classList.remove("oculto");
    $("resultado").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function pintarJuego() {
    $("reloj").textContent = formatoReloj(juego.restante);
    $("puntos").textContent = juego.puntos;
    var frac = cfg.duracion ? juego.restante / cfg.duracion : 0;
    $("barraTiempo").style.width = (frac * 100) + "%";
    var urgente = juego.restante <= 10;
    $("barraTiempo").classList.toggle("urgente", urgente);
    $("reloj").parentNode.classList.toggle("urgente", urgente);
  }

  // 10 por acierto, más bonus por racha y por rapidez. Un fallo resta 5.
  function puntosDelAcierto(ms, racha) {
    var p = 10;
    p += Math.min(racha - 1, 5) * 2;
    if (ms < 1500) p += 5;
    else if (ms < 3000) p += 2;
    return p;
  }

  /* ---------- ejercicio ---------- */

  function elegirAlteracion(letra) {
    if (cfg.acc === "none") return 0;
    if (cfg.dens < 1 && Math.random() > cfg.dens) return 0;
    var sos = PUEDE_SOSTENIDO.indexOf(letra) >= 0;
    var bem = PUEDE_BEMOL.indexOf(letra) >= 0;
    if (cfg.acc === "sharp") return sos ? 1 : 0;
    if (cfg.acc === "flat") return bem ? -1 : 0;
    if (sos && bem) return Math.random() < 0.5 ? 1 : -1;
    return sos ? 1 : bem ? -1 : 0;
  }

  function siguienteNota() {
    if (cfg.modo === "juego" && !juego.activo) return;
    bloqueado = false;
    var clave = cfg.clef === "both" ? (Math.random() < 0.5 ? "treble" : "bass") : cfg.clef;
    var firma = [clave, cfg.range, cfg.acc, cfg.names, cfg.labels].join("|");
    if (firma !== construidoPara) { construirTeclado(clave); construidoPara = firma; }

    var pool = repertorio(clave), n, alter, intentos = 0, anterior = actual && actual.midi;
    do {
      n = pool[Math.floor(Math.random() * pool.length)];
      alter = elegirAlteracion(n.letra);
      intentos++;
    } while (intentos < 60 &&
             ((cfg.dens === 1 && cfg.acc !== "none" && alter === 0) ||
              midiDe(n.letra, n.octava, alter) === anterior));

    actual = { letra: n.letra, octava: n.octava, alter: alter, clave: clave };
    actual.midi = midiDe(n.letra, n.octava, alter);

    $("ctxLabel").textContent = CLAVES[clave].etiqueta + " · " +
      ({ none: "naturales", sharp: "sostenidos", flat: "bemoles", mixed: "mezcla" })[cfg.acc];

    dibujar(actual, clave);
    teclado.limpiar("good", "bad", "press");
    teclado.centrarEn(actual.midi);
    actualizarNav();
    veredicto("");
    if (detector) detector.rearmar();
    stats.t0 = Date.now();
  }

  function coincide(midi) {
    return cfg.entrada === "micro" && cfg.octava === "si"
      ? ((midi % 12) + 12) % 12 === ((actual.midi % 12) + 12) % 12
      : midi === actual.midi;
  }

  function evaluar(midi, elemento) {
    if (!actual || bloqueado) return;
    var tecla = elemento || (teclado && teclado.el(midi));
    var ms = Date.now() - stats.t0;

    if (coincide(midi)) {
      bloqueado = true;
      var acertada = tecla || (teclado && teclado.el(actual.midi));
      if (acertada) acertada.classList.add("good");

      stats.hit++; stats.streak++;
      stats.tiempos.push(ms);
      if (stats.tiempos.length > 20) stats.tiempos.shift();

      var etiqueta = nombreDe(actual.letra, actual.alter) + actual.octava;
      if (juego.activo) {
        var p = puntosDelAcierto(ms, stats.streak);
        juego.puntos += p;
        juego.aciertos++;
        juego.mejorRacha = Math.max(juego.mejorRacha, stats.streak);
        veredicto(etiqueta + " · +" + p, true);
        pintarJuego();
      } else {
        veredicto(etiqueta + " · correcto", true);
      }

      pintar();
      setTimeout(siguienteNota, juego.activo ? 420 : 620);
      return;
    }

    stats.miss++; stats.streak = 0;

    if (juego.activo) {
      // En contrarreloj el fallo resta y se pasa de nota, mostrando cuál era.
      bloqueado = true;
      juego.fallos++;
      juego.puntos = Math.max(0, juego.puntos - 5);
      if (tecla) tecla.classList.add("bad");
      veredicto("Era " + nombreDe(actual.letra, actual.alter) + actual.octava + " · −5", false);
      pintarJuego();
      pintar();
      setTimeout(siguienteNota, 760);
      return;
    }

    if (tecla) tecla.classList.add("bad");
    // Con el piano entero delante, equivocarse de octava es muy distinto de
    // equivocarse de nota: conviene decírselo.
    var mismaNota = ((midi % 12) + 12) % 12 === ((actual.midi % 12) + 12) % 12;
    veredicto(mismaNota
      ? "Esa nota es, pero en otra octava."
      : "Esa no. Cuenta las líneas desde la clave.", false);
    pintar();
    if (detector) detector.rearmar();
    setTimeout(function () { if (tecla) tecla.classList.remove("bad"); }, 420);
  }

  function veredicto(texto, ok) {
    var v = $("verdict");
    v.className = "verdict" + (texto ? " on " + (ok ? "ok" : "no") : "");
    v.textContent = texto || " ";
  }

  function pintar() {
    $("sHit").textContent = stats.hit;
    $("sMiss").textContent = stats.miss;
    $("sStreak").textContent = stats.streak;
    var t = stats.tiempos;
    $("sTime").textContent = t.length
      ? (t.reduce(function (a, b) { return a + b; }, 0) / t.length / 1000).toFixed(1)
      : "—";
  }

  /* ---------- micrófono ---------- */

  function estadoMic(clase, texto) {
    var e = $("micEstado");
    e.className = "mic-estado" + (clase ? " " + clase : "");
    e.textContent = texto;
  }

  function crearDetector() {
    if (detector) return detector;
    var s = SENSIBILIDAD[cfg.sensibilidad] || SENSIBILIDAD.media;
    detector = window.Tono.crear({
      claridadMinima: s.claridadMinima,
      umbralRuido: s.umbralRuido,
      framesEstables: s.framesEstables,

      alEstado: function (estado, mensaje) {
        var boton = $("micToggle");
        if (estado === "calibrando") {
          estadoMic("", mensaje);
          boton.textContent = "Apagar micrófono";
          boton.classList.remove("primary");
          $("micMedidorCaja").removeAttribute("aria-hidden");
          $("afinador").removeAttribute("aria-hidden");
        } else if (estado === "escuchando") {
          estadoMic("vivo", "Escuchando. Toca la nota en tu piano.");
          boton.textContent = "Apagar micrófono";
          boton.classList.remove("primary");
          $("micMedidorCaja").removeAttribute("aria-hidden");
          $("afinador").removeAttribute("aria-hidden");
        } else if (estado === "detenido") {
          estadoMic("", "Pulsa para dar permiso y empezar a escuchar tu piano.");
          boton.textContent = "Activar micrófono";
          boton.classList.add("primary");
          nivelMic(0, null, null);
        } else if (estado === "error" || estado === "inseguro" || estado === "no-soportado") {
          estadoMic("error", mensaje);
          boton.textContent = "Reintentar";
          boton.classList.add("primary");
        } else {
          estadoMic("", mensaje);
        }
      },

      alNivel: nivelMic,

      alDetectar: function (midi) {
        if (cfg.entrada !== "micro") return;
        evaluar(midi, teclado && teclado.el(midi));
      }
    });
    return detector;
  }

  function nivelMic(rms, midi, centesimas) {
    $("micBarra").style.width = Math.max(0, Math.min(100, (rms / 0.12) * 100)) + "%";

    if (midi == null) {
      $("micNota").textContent = "—";
      $("micCents").textContent = "";
      $("aguja").style.left = "50%";
      $("aguja").classList.remove("afinado");
      return;
    }

    $("micNota").textContent = window.Teoria.nombreNota(midi, {
      idioma: cfg.names === "latin" ? "latin" : "letras",
      bemoles: cfg.acc === "flat"
    });
    $("micCents").textContent = (centesimas > 0 ? "+" : "") + centesimas + " cent";
    $("aguja").style.left = (50 + Math.max(-50, Math.min(50, centesimas))) + "%";
    $("aguja").classList.toggle("afinado", Math.abs(centesimas) <= 12);
  }

  function aplicarModoEntrada() {
    var micro = cfg.entrada === "micro";
    $("micPanel").classList.toggle("oculto", !micro);
    $("kbNota").classList.toggle("oculto", !micro);
    $("pie").textContent = micro
      ? "Toca en tu piano la nota que ves escrita."
      : "Toca en el teclado la nota que ves escrita.";
    if (micro) crearDetector();
    else if (detector && detector.activo()) detector.detener();
  }

  function aplicarModo() {
    var esJuego = cfg.modo === "juego";
    $("juegoBar").classList.toggle("oculto", !esJuego);
    // El marcador sigue a la vista durante la partida: da aciertos, fallos y racha
    // en vivo. Lo que se esconde son los botones de estudio, que la descuadrarían.
    $("accionesEstudio").classList.toggle("oculto", esJuego && juego.activo);
    if (!esJuego) {
      clearInterval(juego.timer);
      juego.timer = null;
      juego.activo = false;
      $("juegoVivo").classList.add("oculto");
      $("juegoConfig").classList.remove("oculto");
      $("resultado").classList.add("oculto");
      $("accionesEstudio").classList.remove("oculto");
      siguienteNota();
    } else {
      pintarRecord();
    }
  }

  /* ---------- configuración ---------- */

  function conectarSeg(id, clave, numerico, despues) {
    var caja = $(id);
    if (!caja) return;
    Array.prototype.forEach.call(caja.children, function (b) {
      var valor = numerico ? Number(b.dataset.v) : b.dataset.v;
      b.setAttribute("aria-pressed", valor === cfg[clave] ? "true" : "false");
    });
    caja.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || b.disabled) return;
      Array.prototype.forEach.call(caja.children, function (x) { x.setAttribute("aria-pressed", "false"); });
      b.setAttribute("aria-pressed", "true");
      cfg[clave] = numerico ? Number(b.dataset.v) : b.dataset.v;
      window.Prefs.guardar("lectura.cfg", cfg);
      if (despues) despues();
    });
  }

  function refrescar() { construidoPara = ""; siguienteNota(); }

  conectarSeg("segModo", "modo", false, aplicarModo);
  conectarSeg("segDuracion", "duracion", true, pintarRecord);
  conectarSeg("segEntrada", "entrada", false, function () { aplicarModoEntrada(); refrescar(); });
  conectarSeg("segOctava", "octava", false);
  conectarSeg("segSensibilidad", "sensibilidad", false, function () {
    if (detector) detector.ajustar(SENSIBILIDAD[cfg.sensibilidad] || SENSIBILIDAD.media);
  });
  conectarSeg("segClef", "clef", false, refrescar);
  conectarSeg("segAcc", "acc", false, refrescar);
  conectarSeg("segDens", "dens", true, refrescar);
  conectarSeg("segRange", "range", false, refrescar);
  conectarSeg("segNames", "names", false, function () { pintarGuia(); refrescar(); });
  conectarSeg("segLabels", "labels", false, function () { pintarConmutadorNombres(); refrescar(); });
  conectarSeg("segSound", "sound", false);

  $("micToggle").addEventListener("click", function () {
    var d = crearDetector();
    if (d.activo()) d.detener(); else d.iniciar();
  });

  $("btnJugar").addEventListener("click", empezarPartida);
  $("btnTerminar").addEventListener("click", terminarPartida);
  $("btnOtra").addEventListener("click", empezarPartida);
  $("btnCerrarRes").addEventListener("click", function () {
    $("resultado").classList.add("oculto");
    document.querySelector('#segModo button[data-v="estudio"]').click();
  });

  // Conmutador de nombres, encima del piano. Comparte estado con el control de
  // Configuración: los dos escriben en cfg.labels y se reflejan mutuamente.
  function pintarConmutadorNombres() {
    $("btnNombres").setAttribute("aria-pressed", cfg.labels === "on" ? "true" : "false");
  }

  $("btnNombres").addEventListener("click", function () {
    cfg.labels = cfg.labels === "on" ? "off" : "on";
    window.Prefs.guardar("lectura.cfg", cfg);
    pintarConmutadorNombres();
    sincronizarSeg("segLabels", cfg.labels);
    refrescar();
  });

  function sincronizarSeg(id, valor) {
    var caja = $(id);
    if (!caja) return;
    Array.prototype.forEach.call(caja.children, function (b) {
      b.setAttribute("aria-pressed", b.dataset.v === String(valor) ? "true" : "false");
    });
  }

  $("octMenos").addEventListener("click", function () { teclado.desplazar(-7); });
  $("octMas").addEventListener("click", function () { teclado.desplazar(7); });
  $("octVer").addEventListener("click", function () {
    if (actual) teclado.centrarEn(actual.midi, true);
  });

  var reajuste = null;
  window.addEventListener("resize", function () {
    clearTimeout(reajuste);
    reajuste = setTimeout(reconstruirTeclado, 180);
  });

  $("btnNext").addEventListener("click", function () {
    if (!bloqueado && actual) { stats.miss++; stats.streak = 0; pintar(); }
    siguienteNota();
  });

  $("btnReset").addEventListener("click", function () {
    stats = { hit: 0, miss: 0, streak: 0, tiempos: [], t0: Date.now() };
    pintar();
  });

  /* ---------- arranque ---------- */

  calibrarClaves();
  pintarConmutadorNombres();
  aplicarModoEntrada();
  aplicarModo();
  pintar();
  siguienteNota();
  pintarGuia();

  // Las fuentes pueden llegar después del primer dibujo: recalibrar y repintar.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      calibrarClaves();
      if (actual) dibujar(actual, actual.clave);
      pintarGuia();
    });
  }

  // Al cambiar de tema cambia la tinta del pentagrama: hay que volver a dibujarlo.
  if (window.Tema) {
    window.Tema.alCambiar(function () {
      TINTA = token("--tinta", "#1A1712");
      PAUTA = token("--tinta-pauta", "#4A4238");
      if (actual) dibujar(actual, actual.clave);
      pintarGuia();
    });
  }
})();
