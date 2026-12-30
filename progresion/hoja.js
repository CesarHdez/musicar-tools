/* hoja.js — la hoja para imprimir (o guardar en PDF) de una progresión.
   En pantalla no se ve: hoja.css la muestra sólo al imprimir. Expone window.Hoja. */
(function (global) {
  "use strict";

  var T = global.Teoria;

  function crear(etiqueta, clase, texto) {
    var el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto != null) el.textContent = texto;
    return el;
  }

  /* ---------- teclado ----------
     Va en SVG y no con el teclado de keyboard.js porque los navegadores no
     imprimen los fondos CSS salvo que se active a mano; el relleno de un SVG sí. */

  var ANCHO = 20, ALTO = 62, ANCHO_NEGRA = 13, ALTO_NEGRA = 37, PIE = 13;

  function rangoDe(resuelta) {
    var notas = [];
    resuelta.forEach(function (a) { notas = notas.concat(a.izq, a.der); });
    if (!notas.length) return [48, 72];
    var min = Math.min.apply(null, notas), max = Math.max.apply(null, notas);
    // Se empieza en do o en fa y se acaba en mi o en si: así el dibujo corta
    // siempre entre dos blancas sin negra en medio.
    while (min % 12 !== 0 && min % 12 !== 5) min--;
    while (max % 12 !== 4 && max % 12 !== 11) max++;
    return [min, max];
  }

  // La mano se distingue por color Y por forma (círculo o cuadrado), para que
  // la hoja sirva igual en una impresora en blanco y negro.
  function marca(x, y, mano, dedo) {
    var forma = mano === "der"
      ? '<circle cx="' + x + '" cy="' + y + '" r="7.5" class="m-der"/>'
      : '<rect x="' + (x - 7) + '" y="' + (y - 7) + '" width="14" height="14" rx="1.5" class="m-izq"/>';
    return forma + '<text x="' + x + '" y="' + (y + 3.7) + '" class="dedo dedo-' + mano + '">' + dedo + "</text>";
  }

  function dibujarTeclado(acorde, rango) {
    var dedos = dedosDe(acorde), blancas = "", negras = "", n = 0;
    for (var m = rango[0]; m <= rango[1]; m++) {
      var mano = acorde.der.indexOf(m) >= 0 ? "der" : acorde.izq.indexOf(m) >= 0 ? "izq" : "";
      var pulsada = mano ? " p-" + mano : "";
      if (T.esNegra(m)) {
        var x = n * ANCHO;
        negras += '<rect x="' + (x - ANCHO_NEGRA / 2) + '" y="0" width="' + ANCHO_NEGRA +
          '" height="' + ALTO_NEGRA + '" class="negra' + pulsada + '"/>';
        if (mano) negras += marca(x, ALTO_NEGRA - 10, mano, dedos[m]);
      } else {
        blancas += '<rect x="' + (n * ANCHO) + '" y="0" width="' + ANCHO + '" height="' + ALTO +
          '" class="blanca' + pulsada + '"/>';
        if (mano) blancas += marca((n + 0.5) * ANCHO, ALTO - 11, mano, dedos[m]);
        if (m % 12 === 0) {
          blancas += '<text x="' + ((n + 0.5) * ANCHO) + '" y="' + (ALTO + 10) + '" class="octava">' +
            T.nombreNota(m, {}) + "</text>";
        }
        n++;
      }
    }
    return '<svg viewBox="-1 -1 ' + (n * ANCHO + 2) + " " + (ALTO + PIE + 2) +
      '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' + blancas + negras + "</svg>";
  }

  // "Der. 1-2-5 · Izq. 5" -> { midi: dedo }
  function dedosDe(a) {
    var out = {};
    [["der", /Der\. ([\d-]+)/], ["izq", /Izq\. ([\d-]+)/]].forEach(function (par) {
      var r = par[1].exec(a.digitacion || "");
      var dedos = r ? r[1].split("-") : [];
      a[par[0]].forEach(function (m, i) { out[m] = dedos[i] || ""; });
    });
    return out;
  }

  /* ---------- textos ---------- */

  function descripcion(a) {
    if (!a.acorde) return "";
    var txt = T.describeAcorde(a.acorde, { bemoles: /b/.test(a.acorde.raizNombre) });
    if (a.acorde.bajoPc != null) {
      txt += ", con bajo en " + T.nombreNota(60 + a.acorde.bajoPc, { sinOctava: true, bemoles: bajoBemol(a) });
    }
    return txt;
  }

  function bajoBemol(a) { return /\/[A-G]b/.test(a.cifrado); }

  function notas(a, mano) {
    var mapa = T.deletrearAcorde(a.acorde);
    return a[mano].map(function (m) {
      return T.nombreEnAcorde(m, mapa, { bemoles: bajoBemol(a) });
    }).join(" – ");
  }

  function enumerar(ns) {
    return ns.length < 2 ? String(ns[0]) : ns.slice(0, -1).join(", ") + " y " + ns[ns.length - 1];
  }

  // Un blues tiene doce compases pero pocos acordes distintos: si se repite con
  // las mismas teclas se dibuja una vez y se dice en qué compases suena.
  function agrupar(p, resuelta) {
    var grupos = [], porClave = {};
    resuelta.forEach(function (a, i) {
      var clave = [a.cifrado, a.izq.join(), a.der.join()].join("|");
      var g = porClave[clave];
      if (!g) { g = porClave[clave] = { acorde: a, grados: [], compases: [] }; grupos.push(g); }
      var grado = p.grados[i];
      if (grado && g.grados.indexOf(grado) < 0) g.grados.push(grado);
      g.compases.push(i + 1);
    });
    return grupos;
  }

  /* ---------- secciones ---------- */

  function cabecera(p, rotulo) {
    var h = crear("header", "h-cabecera");
    var logo = crear("img", "h-logo");
    logo.src = "../assets/img/logo.png";
    logo.alt = "";
    var txt = crear("div");
    txt.appendChild(crear("p", "h-rotulo", "Sala Musicar · " + rotulo));
    txt.appendChild(crear("h1", "", p.nombre || p.acordes.join(" · ")));
    txt.appendChild(crear("p", "h-datos", p.grados.join(" – ") + " en " + p.tonalidad +
      (p.nivel ? " · nivel " + p.nivel : "")));
    h.appendChild(txt);
    h.appendChild(logo);
    return h;
  }

  function explicacion(p) {
    var s = crear("section");
    s.appendChild(crear("h2", "", "Así funciona esta progresión"));
    if (p.tip) s.appendChild(crear("p", "", p.tip));

    var n = p.acordes.length;
    var mapa = crear("div", "h-compases");
    mapa.style.gridTemplateColumns = "repeat(" + (n > 6 ? 4 : n) + ", 1fr)";
    p.acordes.forEach(function (cif, i) {
      var c = crear("div", "h-compas");
      c.appendChild(crear("span", "h-num", i + 1));
      c.appendChild(crear("b", "", cif));
      c.appendChild(crear("span", "h-grado", p.grados[i] || ""));
      mapa.appendChild(c);
    });
    s.appendChild(mapa);
    s.appendChild(crear("p", "h-ayuda", "Cada casilla es un compás de 4 tiempos. " +
      "Cuando llegues a la última, vuelve a la primera."));
    return s;
  }

  function filaMano(nombre, mano, a) {
    var p = crear("p", "h-mano");
    p.appendChild(crear("i", "h-ficha " + mano));
    p.appendChild(crear("span", "", nombre + ": "));
    p.appendChild(crear("b", "", notas(a, mano)));
    return p;
  }

  function acordes(p, resuelta) {
    var s = crear("section");
    s.appendChild(crear("h2", "", "Toca cada acorde con las dos manos"));
    s.appendChild(crear("p", "h-ayuda", "El círculo azul es la mano derecha y el cuadrado naranja, la izquierda. " +
      "El número es el dedo: 1 es el pulgar y 5 el meñique. Do4 es el do central."));

    var rango = rangoDe(resuelta), repite = p.acordes.length > 6;
    agrupar(p, resuelta).forEach(function (g) {
      var a = g.acorde, fila = crear("article", "h-acorde"), txt = crear("div", "h-texto");
      var h = crear("h3", "", a.cifrado);
      h.appendChild(crear("span", "h-grado", "grado " + g.grados.join(" / ")));
      txt.appendChild(h);
      txt.appendChild(crear("p", "", descripcion(a)));
      if (a.posicion) txt.appendChild(crear("p", "h-ayuda", "Derecha en " + a.posicion));
      if (repite || g.compases.length > 1) {
        txt.appendChild(crear("p", "h-ayuda",
          (g.compases.length > 1 ? "Compases " : "Compás ") + enumerar(g.compases)));
      }

      var dib = crear("div", "h-dibujo");
      dib.innerHTML = dibujarTeclado(a, rango);
      var manos = crear("div", "h-manos");
      manos.appendChild(filaMano("Izquierda", "izq", a));
      manos.appendChild(filaMano("Derecha", "der", a));
      dib.appendChild(manos);

      fila.appendChild(txt);
      fila.appendChild(dib);
      s.appendChild(fila);
    });
    return s;
  }

  function canciones(p) {
    var s = crear("section");
    s.className = "h-juntas";
    s.appendChild(crear("h2", "", "Canciones que puedes tocar con ella"));
    var ul = crear("ul", "h-canciones");
    p.canciones.forEach(function (c) {
      var li = crear("li");
      li.appendChild(crear("b", "", c.titulo));
      if (c.artista) li.appendChild(crear("span", "", " · " + c.artista));
      if (c.nota) li.appendChild(crear("div", "h-ayuda", c.nota));
      ul.appendChild(li);
    });
    s.appendChild(ul);
    return s;
  }

  /* ---------- API ---------- */

  var tituloPdf = "", tituloPagina = document.title;

  function montar(p, resuelta, rotulo) {
    var caja = document.getElementById("hoja");
    caja.innerHTML = "";
    caja.appendChild(cabecera(p, rotulo));
    caja.appendChild(explicacion(p));
    caja.appendChild(acordes(p, resuelta));
    if (p.canciones && p.canciones.length) caja.appendChild(canciones(p));
    caja.appendChild(crear("p", "h-pie", "Escúchala y practícala en " +
      location.host + location.pathname + "?p=" + encodeURIComponent(p.id)));

    tituloPdf = "Progresión " + p.acordes.slice(0, 6).join(" ") + " - " + (p.nombre || p.tonalidad) + " - Sala Musicar";
    // Hasta que no hay hoja, imprimir saca la página tal cual (p. ej. si falló la carga).
    document.body.classList.add("con-hoja");
  }

  // El navegador propone el título de la página como nombre del PDF.
  global.addEventListener("beforeprint", function () { if (tituloPdf) document.title = tituloPdf; });
  global.addEventListener("afterprint", function () { document.title = tituloPagina; });

  global.Hoja = { montar: montar, imprimir: function () { global.print(); } };
})(window);
