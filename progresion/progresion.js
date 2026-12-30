/* progresion.js — la progresión de la semana, alimentada por data/progresiones.json. */
(function () {
  "use strict";

  var RUTA_DATOS = "../data/progresiones.json";
  var PULSOS_POR_ACORDE = 4;          // un acorde por compás de 4/4

  var banco = null, lista = [], actual = null, resuelta = [], idx = 0;
  var teclado = null, reproduciendo = false, temporizador = null;
  var filtro = { nivel: "todos", familia: "todas" };

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- semana y rotación ---------- */

  function lunesDe(fecha) {
    var d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  }

  function fechaISO(txt) {
    var p = String(txt).split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function semanasDesde(ancla, hoy) {
    var a = lunesDe(ancla), b = lunesDe(hoy);
    return Math.round((b - a) / (7 * 24 * 3600 * 1000));
  }

  // Generador determinista: la misma semana da siempre la misma progresión.
  function prng(semilla) {
    var s = semilla >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function barajar(n, semilla) {
    var orden = [], i, j, tmp, r = prng(semilla);
    for (i = 0; i < n; i++) orden.push(i);
    for (i = n - 1; i > 0; i--) {
      j = Math.floor(r() * (i + 1));
      tmp = orden[i]; orden[i] = orden[j]; orden[j] = tmp;
    }
    return orden;
  }

  // Recorre el banco entero antes de repetir, y nunca repite la semana anterior
  // al pasar de un ciclo al siguiente.
  function progresionDeLaSemana(total, semana) {
    if (total === 0) return 0;
    var ciclo = Math.floor(semana / total), pos = ((semana % total) + total) % total;
    var orden = barajar(total, ciclo + 1);
    if (pos === 0 && total > 1) {
      var anterior = barajar(total, ciclo);
      if (orden[0] === anterior[total - 1]) {
        var tmp = orden[0]; orden[0] = orden[1]; orden[1] = tmp;
      }
    }
    return orden[pos];
  }

  function rangoSemana(lunes) {
    var domingo = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 6);
    var fmtDia = new Intl.DateTimeFormat("es", { day: "numeric" });
    var fmtCompleto = new Intl.DateTimeFormat("es", { day: "numeric", month: "long" });
    return lunes.getMonth() === domingo.getMonth()
      ? "Semana del " + fmtDia.format(lunes) + " al " + fmtCompleto.format(domingo)
      : "Semana del " + fmtCompleto.format(lunes) + " al " + fmtCompleto.format(domingo);
  }

  /* ---------- carga ---------- */

  function arrancar() {
    fetch(RUTA_DATOS, { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (d) {
        banco = d;
        lista = d.progresiones || [];
        if (!lista.length) throw new Error("El banco está vacío.");
        $("cargando").classList.add("oculto");
        $("contenido").classList.remove("oculto");
        montarFiltros();
        montarBanco();
        elegirInicial();
      })
      .catch(fallo);
  }

  function fallo(e) {
    var caja = $("cargando");
    caja.className = "panel aviso error";
    caja.innerHTML = "No se pudo leer <strong>data/progresiones.json</strong> (" +
      String(e.message || e) + ").<br>Si abriste el archivo con doble clic, el navegador bloquea la lectura. " +
      "Publica el sitio o levanta un servidor local:<code>python -m http.server 8000</code>";
    $("kicker").textContent = "Error de carga";
    $("titulo").textContent = "—";
  }

  function elegirInicial() {
    var pedido = new URLSearchParams(location.search).get("p");
    var i = pedido ? indicePorId(pedido) : -1;
    if (i < 0) {
      var ancla = fechaISO(banco.ancla_semana || "2026-01-05");
      i = progresionDeLaSemana(lista.length, semanasDesde(ancla, new Date()));
      seleccionar(i, true);
    } else {
      seleccionar(i, false);
    }
  }

  function indicePorId(id) {
    for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return i;
    return -1;
  }

  /* ---------- selección de progresión ---------- */

  function seleccionar(i, esDeLaSemana) {
    detener();
    actual = lista[i];
    resuelta = window.Teoria.resolverProgresion(actual.acordes, actual.voicings);
    idx = 0;

    $("kicker").textContent = esDeLaSemana
      ? rangoSemana(lunesDe(new Date()))
      : (actual.nivel ? "Nivel " + actual.nivel : "Del banco");
    $("titulo").textContent = actual.acordes.join(" · ");
    $("roman").textContent = actual.grados.join(" – ") + " en " + actual.tonalidad +
      (actual.nombre ? " · " + actual.nombre : "");

    var url = new URL(location.href);
    if (esDeLaSemana) url.searchParams.delete("p"); else url.searchParams.set("p", actual.id);
    history.replaceState(null, "", url);

    montarAcordes();
    montarTeclado();
    montarCanciones();
    window.Hoja.montar(actual, resuelta, esDeLaSemana ? $("kicker").textContent : "Progresión de acordes");
    marcarBancoActivo();
    verAcorde(0);
  }

  /* ---------- fila de acordes ---------- */

  function montarAcordes() {
    var caja = $("chords");
    caja.innerHTML = "";
    caja.classList.toggle("densa", actual.acordes.length > 6);
    actual.acordes.forEach(function (cif, i) {
      var b = document.createElement("button");
      b.className = "ch";
      b.type = "button";
      b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
      b.innerHTML = '<div class="n"></div><div class="g"></div>';
      b.querySelector(".n").textContent = cif;
      b.querySelector(".g").textContent = actual.grados[i] || "";
      b.addEventListener("click", function () { detener(); verAcorde(i); });
      caja.appendChild(b);
    });
  }

  /* ---------- teclado ---------- */

  function montarTeclado() {
    var min = 36, max = 84;
    resuelta.forEach(function (a) {
      a.izq.concat(a.der).forEach(function (m) {
        if (m < min) min = m;
        if (m > max) max = m;
      });
    });
    teclado = window.Teclado.crear($("kb"), {
      desde: min, hasta: max,
      anchoBlanca: 30,     // cómodo en pantalla grande
      anchoMinimo: 22,     // por debajo de esto no se distinguen las teclas
      ajustar: true,
      alto: 132,
      etiquetas: "do", idioma: "latin",
      bemoles: /b/.test(actual.tonica || "") || actual.modo === "menor"
    });
  }

  function pintarTeclado() {
    teclado.limpiar("rh", "lh");
    teclado.marcar(resuelta[idx].der, "rh");
    teclado.marcar(resuelta[idx].izq, "lh");

    // En pantallas estrechas el teclado no cabe entero: se traen a la vista las
    // dos manos, que es lo único que el estudiante necesita mirar.
    var notas = resuelta[idx].izq.concat(resuelta[idx].der);
    if (notas.length) {
      var centro = Math.round((Math.min.apply(null, notas) + Math.max.apply(null, notas)) / 2);
      teclado.centrarEn(centro);
    }
  }

  /* ---------- detalle ---------- */

  // Los nombres salen del propio acorde, no de la tonalidad: el 7 de F7 es mi bemol.
  function nombres(midis, mapa) {
    return midis.map(function (m) {
      return window.Teoria.nombreEnAcorde(m, mapa, { idioma: "letras" });
    }).join(" – ");
  }

  function verAcorde(i) {
    idx = i;
    Array.prototype.forEach.call($("chords").children, function (b, j) {
      b.setAttribute("aria-pressed", j === i ? "true" : "false");
    });

    var a = resuelta[i];
    var mapa = window.Teoria.deletrearAcorde(a.acorde);
    var dl = document.createElement("dl");
    [
      ["Derecha", nombres(a.der, mapa)],
      ["Izquierda", nombres(a.izq, mapa)],
      ["Posición", a.posicion],
      ["Dedos", a.digitacion]
    ].forEach(function (par) {
      var dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = par[0]; dd.textContent = par[1];
      dl.appendChild(dt); dl.appendChild(dd);
    });

    var caja = $("detalle");
    caja.innerHTML = "";
    var h = document.createElement("h2");
    h.textContent = a.cifrado + " · grado " + (actual.grados[i] || "");
    caja.appendChild(h);
    caja.appendChild(dl);

    if (actual.tip) {
      var p = document.createElement("p");
      p.className = "tip";
      p.textContent = actual.tip;
      caja.appendChild(p);
    }

    pintarTeclado();
  }

  /* ---------- canciones ---------- */

  function montarCanciones() {
    var ul = $("songs");
    ul.innerHTML = "";
    (actual.canciones || []).forEach(function (c) {
      var li = document.createElement("li");
      var t = document.createElement("div"); t.textContent = c.titulo;
      var a = document.createElement("div"); a.className = "who"; a.textContent = c.artista || "";
      li.appendChild(t); li.appendChild(a);
      if (c.nota) {
        var n = document.createElement("div"); n.className = "key"; n.textContent = c.nota;
        li.appendChild(n);
      }
      ul.appendChild(li);
    });
  }

  /* ---------- transporte ---------- */

  function segundosPorAcorde() {
    return (60 / Number($("bpm").value)) * PULSOS_POR_ACORDE;
  }

  function tocar(i, dur) {
    window.Audio2.acorde(resuelta[i].izq, resuelta[i].der, { duracion: dur });
  }

  function detener() {
    reproduciendo = false;
    clearTimeout(temporizador);
    var b = $("play");
    if (b) b.textContent = "Reproducir el ciclo";
  }

  function montarTransporte() {
    $("bpm").addEventListener("input", function () {
      $("bpmLabel").textContent = this.value + " bpm";
    });

    $("play").addEventListener("click", function () {
      if (reproduciendo) { detener(); return; }
      reproduciendo = true;
      this.textContent = "Detener";
      var i = 0;
      (function ciclo() {
        if (!reproduciendo) return;
        var n = i % resuelta.length;
        verAcorde(n);
        tocar(n, segundosPorAcorde() * 0.95);
        i++;
        temporizador = setTimeout(ciclo, segundosPorAcorde() * 1000);
      })();
    });

    $("uno").addEventListener("click", function () { tocar(idx, 2.2); });

    $("imprimir").addEventListener("click", function () { detener(); window.Hoja.imprimir(); });
  }

  /* ---------- explorador del banco ---------- */

  function familias() {
    var vistas = [];
    lista.forEach(function (p) { if (p.familia && vistas.indexOf(p.familia) < 0) vistas.push(p.familia); });
    return vistas.sort();
  }

  var ETIQUETA_FAMILIA = {
    pop: "Pop", rock: "Rock", jazz: "Jazz", blues: "Blues",
    latino: "Latino", clasico: "Clásico", gospel: "Gospel", modal: "Modal"
  };

  function montarFiltros() {
    var caja = $("segFamilia");
    caja.innerHTML = "";
    [["todas", "Todas"]].concat(familias().map(function (f) {
      return [f, ETIQUETA_FAMILIA[f] || f];
    })).forEach(function (par, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.dataset.v = par[0];
      b.textContent = par[1];
      b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
      caja.appendChild(b);
    });

    conectarSeg("segNivel", "nivel");
    conectarSeg("segFamilia", "familia");
  }

  function conectarSeg(id, clave) {
    var caja = $(id);
    caja.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      Array.prototype.forEach.call(caja.children, function (x) { x.setAttribute("aria-pressed", "false"); });
      b.setAttribute("aria-pressed", "true");
      filtro[clave] = b.dataset.v;
      montarBanco();
    });
  }

  function montarBanco() {
    var ul = $("banco");
    ul.innerHTML = "";
    var visibles = lista.filter(function (p) {
      return (filtro.nivel === "todos" || p.nivel === filtro.nivel) &&
             (filtro.familia === "todas" || p.familia === filtro.familia);
    });

    $("contador").textContent = visibles.length === lista.length
      ? lista.length + " progresiones en el banco"
      : visibles.length + " de " + lista.length + " progresiones";

    visibles.forEach(function (p) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.dataset.id = p.id;

      var t = document.createElement("div");
      t.className = "bt";
      t.textContent = p.nombre + " · " + p.acordes.join(" ");

      var s = document.createElement("div");
      s.className = "bs";
      s.textContent = p.grados.join(" – ") + " · " + p.tonalidad + " · " + (p.nivel || "");

      b.appendChild(t); b.appendChild(s);
      b.addEventListener("click", function () {
        seleccionar(indicePorId(p.id), false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      li.appendChild(b);
      ul.appendChild(li);
    });

    marcarBancoActivo();
  }

  function marcarBancoActivo() {
    if (!actual) return;
    Array.prototype.forEach.call($("banco").children, function (li) {
      var b = li.firstChild;
      b.setAttribute("aria-current", b.dataset.id === actual.id ? "true" : "false");
    });
  }

  /* ---------- arranque ---------- */

  montarTransporte();
  arrancar();
})();
