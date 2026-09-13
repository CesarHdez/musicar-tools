/* keyboard.js — teclado de piano dibujado en HTML, compartido por las dos herramientas.
   Expone window.Teclado. */
(function (global) {
  "use strict";

  var BLANCAS_PC = [0, 2, 4, 5, 7, 9, 11];      // do re mi fa sol la si
  var SIN_NEGRA_DERECHA = [4, 11];              // mi y si no tienen negra a su derecha

  function esBlanca(midi) { return BLANCAS_PC.indexOf(((midi % 12) + 12) % 12) >= 0; }

  function bajarABlanca(m) { while (!esBlanca(m)) m--; return m; }
  function subirABlanca(m) { while (!esBlanca(m)) m++; return m; }

  function etiquetaDe(midi, opts) {
    if (opts.etiquetas === "ninguna") return "";
    var pc = ((midi % 12) + 12) % 12;
    if (opts.etiquetas === "do" && pc !== 0) return "";
    var nombre = global.Teoria.nombreNota(midi, {
      idioma: opts.idioma, bemoles: opts.bemoles, sinOctava: true
    });
    return pc === 0 ? nombre + (Math.floor(midi / 12) - 1) : nombre;
  }

  // Ancho útil de la caja con scroll, descontando su relleno.
  function anchoDisponible(caja) {
    if (!caja) return 0;
    var cs = global.getComputedStyle(caja);
    return caja.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
  }

  function crear(contenedor, opciones) {
    var opts = Object.assign({
      desde: 60, hasta: 84,
      anchoBlanca: 40,          // ancho preferido (y máximo)
      anchoMinimo: 30,          // por debajo de esto no se encoge: se hace scroll
      ajustar: true,            // encoger para que quepa el registro entero
      alto: 140, altoNegra: 0.62,
      etiquetas: "todas",        // "todas" | "do" | "ninguna"
      idioma: "latin",
      bemoles: false,
      interactivo: false,
      alTocar: null
    }, opciones || {});

    var caja = contenedor.parentElement;
    var desde = bajarABlanca(opts.desde), hasta = subirABlanca(opts.hasta);

    var blancas = [], m;
    for (m = desde; m <= hasta; m++) if (esBlanca(m)) blancas.push(m);

    // Si cabe entero, se reparte el ancho disponible; si no, se usa el mínimo
    // y la caja hace scroll (con los controles de octava que ponga la página).
    var ancho = opts.anchoBlanca;
    if (opts.ajustar) {
      var disponible = anchoDisponible(caja);
      if (disponible > 40) {
        var ideal = Math.floor(disponible / blancas.length);
        ancho = Math.max(opts.anchoMinimo, Math.min(opts.anchoBlanca, ideal));
      }
    }
    var anchoNegra = Math.round(ancho * 0.64);

    contenedor.innerHTML = "";
    contenedor.classList.add("kb");
    contenedor.style.height = opts.alto + "px";
    contenedor.style.width = (blancas.length * ancho) + "px";

    var teclas = {};

    blancas.forEach(function (midi) {
      var el = document.createElement(opts.interactivo ? "button" : "div");
      if (opts.interactivo) el.type = "button";
      el.className = "wk";
      el.style.flex = "0 0 " + ancho + "px";
      el.dataset.midi = midi;
      el.textContent = etiquetaDe(midi, opts);
      contenedor.appendChild(el);
      teclas[midi] = el;
    });

    blancas.forEach(function (midi, i) {
      var pc = ((midi % 12) + 12) % 12;
      if (SIN_NEGRA_DERECHA.indexOf(pc) >= 0) return;
      if (i === blancas.length - 1) return;
      var negra = midi + 1;
      var el = document.createElement(opts.interactivo ? "button" : "div");
      if (opts.interactivo) el.type = "button";
      el.className = "bk";
      el.style.width = anchoNegra + "px";
      el.style.height = Math.round(opts.alto * opts.altoNegra) + "px";
      el.style.left = ((i + 1) * ancho - anchoNegra / 2) + "px";
      el.dataset.midi = negra;
      el.textContent = opts.etiquetas === "todas" ? etiquetaDe(negra, opts) : "";
      contenedor.appendChild(el);
      teclas[negra] = el;
    });

    // Animación propia en vez de scrollTo({behavior:"smooth"}): esa API se ignora
    // en bastantes navegadores y ajustes, y aquí el desplazamiento no puede fallar.
    var animacion = null, oyentes = [];

    // Se avisa a mano al terminar de mover, sin confiar en el evento "scroll":
    // al mover el scroll por código no siempre llega a tiempo, y la etiqueta del
    // registro se quedaba mostrando la octava anterior.
    function notificar() {
      oyentes.forEach(function (fn) { try { fn(); } catch (e) { /* un oyente roto no para el resto */ } });
    }

    function desplazarA(izquierda, suave) {
      if (!caja) return;
      var max = contenedor.scrollWidth - caja.clientWidth;
      var destino = Math.max(0, Math.min(max, izquierda));
      clearInterval(animacion);
      animacion = null;

      var menosMovimiento = global.matchMedia &&
        global.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (!suave || menosMovimiento || Math.abs(destino - caja.scrollLeft) < 2) {
        caja.scrollLeft = destino;
        notificar();
        return;
      }

      var inicio = caja.scrollLeft, t0 = Date.now(), dur = 220;
      animacion = setInterval(function () {
        var k = Math.min(1, (Date.now() - t0) / dur);
        var suavizado = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        caja.scrollLeft = inicio + (destino - inicio) * suavizado;
        notificar();
        if (k >= 1) { clearInterval(animacion); animacion = null; notificar(); }
      }, 16);
    }

    var api = {
      elemento: contenedor,
      teclas: teclas,
      rango: [desde, hasta],
      anchoBlanca: ancho,
      blancas: blancas,

      el: function (midi) { return teclas[midi] || null; },

      marcar: function (midis, clase) {
        (midis || []).forEach(function (m) { if (teclas[m]) teclas[m].classList.add(clase); });
      },

      limpiar: function () {
        var clases = Array.prototype.slice.call(arguments);
        Object.keys(teclas).forEach(function (m) {
          clases.forEach(function (c) { teclas[m].classList.remove(c); });
        });
      },

      silenciar: function (predicado) {
        Object.keys(teclas).forEach(function (m) {
          teclas[m].classList.toggle("mute", !!predicado && predicado(Number(m)));
        });
      },

      // ¿El teclado es más ancho que su caja? Entonces hace falta poder moverlo.
      desbordado: function () {
        return !!caja && contenedor.scrollWidth > caja.clientWidth + 1;
      },

      // Desplaza el teclado un número de teclas blancas (7 = una octava).
      desplazar: function (blancasDelta) {
        if (!caja) return;
        desplazarA(caja.scrollLeft + blancasDelta * ancho, true);
      },

      // Trae una nota a la vista, pero sólo si hace falta: si ya se ve, no mueve
      // nada, para que el teclado no salte en cada nota nueva.
      centrarEn: function (midi, forzar) {
        var el = teclas[midi];
        if (!el || !caja || !api.desbordado()) return;
        var izq = el.offsetLeft, der = izq + el.offsetWidth;
        var vIzq = caja.scrollLeft, vDer = vIzq + caja.clientWidth;
        if (!forzar && izq >= vIzq + 2 && der <= vDer - 2) return;
        desplazarA(izq - caja.clientWidth / 2 + el.offsetWidth / 2, true);
      },

      // Notas blancas completamente visibles ahora mismo (para etiquetar el registro).
      visibles: function () {
        if (!caja) return blancas.slice();
        var vIzq = caja.scrollLeft, vDer = vIzq + caja.clientWidth;
        return blancas.filter(function (midi) {
          var el = teclas[midi];
          return el.offsetLeft >= vIzq - 1 && el.offsetLeft + el.offsetWidth <= vDer + 1;
        });
      },

      // Avisa cuando cambia la parte visible del teclado, tanto si el movimiento
      // vino del dedo como si lo hizo el propio código.
      alDesplazar: function (fn) {
        oyentes.push(fn);
      }
    };

    if (caja) {
      if (caja._oyenteScroll) caja.removeEventListener("scroll", caja._oyenteScroll);
      caja._oyenteScroll = function () { if (!animacion) notificar(); };
      caja.addEventListener("scroll", caja._oyenteScroll, { passive: true });
    }

    if (opts.interactivo && typeof opts.alTocar === "function") {
      contenedor.addEventListener("pointerdown", function (e) {
        var t = e.target.closest(".wk,.bk");
        if (!t || t.classList.contains("mute")) return;
        e.preventDefault();
        opts.alTocar(Number(t.dataset.midi), t);
      });
    }

    return api;
  }

  global.Teclado = { crear: crear, esBlanca: esBlanca };
})(window);
