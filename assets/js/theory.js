/* theory.js — notas, cifrados y cálculo de voicings.
   Sin dependencias. Expone window.Teoria. */
(function (global) {
  "use strict";

  var LETRAS = ["C", "D", "E", "F", "G", "A", "B"];
  var LATIN = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };
  var SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  var PC_SOSTENIDO = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var PC_BEMOL = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

  /* ---------- notas ---------- */

  // "F#3" | "Bb2" | "C4"  ->  número MIDI
  function aMidi(nota) {
    var m = /^([A-G])([#b]*)(-?\d+)$/.exec(String(nota).trim());
    if (!m) return null;
    var alt = 0;
    for (var i = 0; i < m[2].length; i++) alt += m[2][i] === "#" ? 1 : -1;
    return 12 * (parseInt(m[3], 10) + 1) + SEMI[m[1]] + alt;
  }

  // número MIDI -> "F#3" (o "Gb3" si se piden bemoles)
  function aNota(midi, bemoles) {
    var tabla = bemoles ? PC_BEMOL : PC_SOSTENIDO;
    return tabla[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  }

  // "F#3" -> "Fa♯3" en español, o "F♯3" en letras
  function nombreNota(midi, opts) {
    opts = opts || {};
    var bemoles = !!opts.bemoles;
    var cifra = aNota(midi, bemoles);
    var letra = cifra[0];
    var alt = cifra.length > 2 ? cifra[1] : "";
    var octava = cifra.replace(/^[A-G][#b]?/, "");
    var base = opts.idioma === "letras" ? letra : LATIN[letra];
    var signo = alt === "#" ? "♯" : alt === "b" ? "♭" : "";
    return base + signo + (opts.sinOctava ? "" : octava);
  }

  function esNegra(midi) {
    var pc = ((midi % 12) + 12) % 12;
    return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
  }

  /* ---------- cifrados ---------- */

  // [sufijo, semitonos desde la raíz, etiqueta, grado diatónico de cada nota].
  // Los grados son los que permiten deletrear bien: el 7 de F7 es mi bemol, no re sostenido.
  // El orden importa: se prueba de sufijo más largo a más corto.
  var CALIDADES = [
    ["maj13", [0, 4, 7, 11, 14, 21], "maj13", [1, 3, 5, 7, 9, 13]],
    ["maj9", [0, 4, 7, 11, 14], "maj9", [1, 3, 5, 7, 9]],
    ["maj7", [0, 4, 7, 11], "maj7", [1, 3, 5, 7]],
    ["m7b5", [0, 3, 6, 10], "m7b5", [1, 3, 5, 7]],
    ["m11", [0, 3, 7, 10, 17], "m11", [1, 3, 5, 7, 11]],
    ["mmaj7", [0, 3, 7, 11], "mMaj7", [1, 3, 5, 7]],
    ["dim7", [0, 3, 6, 9], "dim7", [1, 3, 5, 7]],
    ["7sus4", [0, 5, 7, 10], "7sus4", [1, 4, 5, 7]],
    ["7b9", [0, 4, 7, 10, 13], "7b9", [1, 3, 5, 7, 9]],
    ["7#9", [0, 4, 7, 10, 15], "7#9", [1, 3, 5, 7, 9]],
    ["add9", [0, 4, 7, 14], "add9", [1, 3, 5, 9]],
    ["sus4", [0, 5, 7], "sus4", [1, 4, 5]],
    ["sus2", [0, 2, 7], "sus2", [1, 2, 5]],
    ["dim", [0, 3, 6], "dim", [1, 3, 5]],
    ["aug", [0, 4, 8], "aug", [1, 3, 5]],
    ["m13", [0, 3, 7, 10, 21], "m13", [1, 3, 5, 7, 13]],
    ["m9", [0, 3, 7, 10, 14], "m9", [1, 3, 5, 7, 9]],
    ["m7", [0, 3, 7, 10], "m7", [1, 3, 5, 7]],
    ["m6", [0, 3, 7, 9], "m6", [1, 3, 5, 6]],
    ["13", [0, 4, 7, 10, 21], "13", [1, 3, 5, 7, 13]],
    ["11", [0, 4, 7, 10, 17], "11", [1, 3, 5, 7, 11]],
    ["9", [0, 4, 7, 10, 14], "9", [1, 3, 5, 7, 9]],
    ["7", [0, 4, 7, 10], "7", [1, 3, 5, 7]],
    ["6", [0, 4, 7, 9], "6", [1, 3, 5, 6]],
    ["m", [0, 3, 7], "m", [1, 3, 5]],
    ["+", [0, 4, 8], "aug", [1, 3, 5]],
    ["", [0, 4, 7], "", [1, 3, 5]]
  ];

  var NOMBRE_CALIDAD = {
    "": "mayor", m: "menor", maj7: "mayor con séptima mayor", m7: "menor con séptima",
    "7": "séptima de dominante", m7b5: "semidisminuido", dim: "disminuido",
    dim7: "disminuido con séptima", aug: "aumentado", sus4: "con cuarta suspendida",
    sus2: "con segunda suspendida", "6": "con sexta", m6: "menor con sexta",
    "9": "novena de dominante", maj9: "novena mayor", m9: "menor con novena",
    "13": "trecena de dominante", maj13: "trecena mayor", m13: "menor con trecena",
    "11": "oncena", m11: "menor con oncena", "7sus4": "séptima con cuarta suspendida",
    mMaj7: "menor con séptima mayor", "7b9": "dominante con novena bemol",
    "7#9": "dominante con novena sostenida", add9: "con novena añadida"
  };

  // "Cmaj7/E" -> { cifrado, raiz (pc), calidad, intervalos, bajo (pc|null) }
  function acorde(cifrado) {
    var txt = String(cifrado).trim().replace(/♯/g, "#").replace(/♭/g, "b");
    var bajoPc = null, partes = txt.split("/");
    if (partes.length === 2) {
      var b = /^([A-G])([#b]?)$/.exec(partes[1].trim());
      if (b) bajoPc = (SEMI[b[1]] + (b[2] === "#" ? 1 : b[2] === "b" ? -1 : 0) + 12) % 12;
      txt = partes[0];
    }
    var r = /^([A-G])([#b]?)(.*)$/.exec(txt.trim());
    if (!r) return null;
    var raiz = (SEMI[r[1]] + (r[2] === "#" ? 1 : r[2] === "b" ? -1 : 0) + 12) % 12;
    var resto = r[3].replace(/^(maj|Maj|MAJ|M(?![a-z]))/, "maj").replace(/^min/, "m").replace(/^°/, "dim").replace(/^ø/, "m7b5");
    for (var i = 0; i < CALIDADES.length; i++) {
      if (resto === CALIDADES[i][0]) {
        return {
          cifrado: String(cifrado).trim(),
          raizPc: raiz,
          raizNombre: r[1] + r[2],
          calidad: CALIDADES[i][2],
          intervalos: CALIDADES[i][1].slice(),
          grados: CALIDADES[i][3].slice(),
          bajoPc: bajoPc
        };
      }
    }
    return null;
  }

  // Ortografía correcta de cada nota del acorde: devuelve { claseDeAltura: {letra, alt} }.
  // Así el 7 de F7 sale como mi bemol y no como re sostenido.
  function deletrearAcorde(a) {
    var mapa = {};
    if (!a) return mapa;
    var raizIdx = LETRAS.indexOf(a.raizNombre[0]);
    if (raizIdx < 0) return mapa;
    a.intervalos.forEach(function (iv, k) {
      var grado = (a.grados && a.grados[k]) || 1;
      var letra = LETRAS[(raizIdx + (grado - 1)) % 7];
      var pc = (a.raizPc + iv) % 12;
      var alt = (((pc - SEMI[letra]) % 12) + 18) % 12 - 6;
      mapa[pc] = { letra: letra, alt: alt };
    });
    return mapa;
  }

  var SIGNOS = { "-2": "♭♭", "-1": "♭", 0: "", 1: "♯", 2: "𝄪" };

  // Como nombreNota, pero respetando la ortografía del acorde cuando se conoce.
  function nombreEnAcorde(midi, mapa, opts) {
    opts = opts || {};
    var pc = ((midi % 12) + 12) % 12;
    var e = mapa && mapa[pc];
    if (!e) return nombreNota(midi, opts);
    var base = opts.idioma === "letras" ? e.letra : LATIN[e.letra];
    var signo = SIGNOS[String(e.alt)] || "";
    // La octava es la de la letra sin alterar: do bemol suena como si, pero se
    // numera con el do siguiente (do♭5, no do♭4).
    var octava = Math.floor((midi - e.alt) / 12) - 1;
    return base + signo + (opts.sinOctava ? "" : octava);
  }

  function describeAcorde(a, opts) {
    if (!a) return "";
    var raiz = nombreNota(60 + a.raizPc, { idioma: (opts || {}).idioma, bemoles: (opts || {}).bemoles, sinOctava: true });
    return raiz + " " + (NOMBRE_CALIDAD[a.calidad] || a.calidad);
  }

  /* ---------- voicings ---------- */

  var CENTRO_DER = 68;      // sol♯4: centro de gravedad de la mano derecha
  var CENTRO_IZQ = 45;      // la2: centro de gravedad de la mano izquierda
  var MAX_VOCES_DER = 4;

  // Reduce acordes de 5 sonidos a 4 quitando la quinta (la voz más prescindible).
  function vocesDerecha(a) {
    var iv = a.intervalos.slice();
    while (iv.length > MAX_VOCES_DER) {
      var q = iv.indexOf(7);
      if (q > 0) iv.splice(q, 1);
      else iv.splice(iv.length - 2, 1);
    }
    return iv.map(function (x) { return (a.raizPc + x) % 12; });
  }

  // Todas las disposiciones cerradas posibles del acorde dentro del registro útil.
  function candidatos(pcs) {
    var out = [], n = pcs.length;
    for (var rot = 0; rot < n; rot++) {
      for (var base = 55; base <= 76; base++) {
        if (base % 12 !== pcs[rot] % 12) continue;
        var voz = [base], prev = base, ok = true;
        for (var k = 1; k < n; k++) {
          var pc = pcs[(rot + k) % n], sig = prev + (((pc - prev) % 12) + 12) % 12;
          if (sig === prev) sig += 12;
          voz.push(sig); prev = sig;
        }
        if (voz[voz.length - 1] > 88) ok = false;
        if (ok) out.push(voz);
      }
    }
    return out;
  }

  function distancia(voz, previo) {
    if (!previo || !previo.length) return 0;
    var total = 0;
    voz.forEach(function (n) {
      var mejor = 99;
      previo.forEach(function (p) { mejor = Math.min(mejor, Math.abs(n - p)); });
      total += mejor;
    });
    return total / voz.length;
  }

  // Elige la disposición que menos mueve las manos respecto al acorde anterior.
  function voicingDerecha(a, previo) {
    var pcs = vocesDerecha(a), cands = candidatos(pcs);
    if (!cands.length) return [];
    var mejor = null, mejorPuntaje = Infinity;
    cands.forEach(function (v) {
      var centro = v.reduce(function (s, x) { return s + x; }, 0) / v.length;
      var puntaje = distancia(v, previo) * 1.6 + Math.abs(centro - CENTRO_DER) * 0.55;
      if (puntaje < mejorPuntaje) { mejorPuntaje = puntaje; mejor = v; }
    });
    return mejor;
  }

  function voicingIzquierda(a) {
    var pc = a.bajoPc == null ? a.raizPc : a.bajoPc, mejor = null;
    for (var m = 33; m <= 57; m++) {
      if (((m % 12) + 12) % 12 !== pc) continue;
      if (mejor === null || Math.abs(m - CENTRO_IZQ) < Math.abs(mejor - CENTRO_IZQ)) mejor = m;
    }
    return mejor === null ? [] : [mejor];
  }

  function inversion(a, der) {
    if (!der || !der.length) return "";
    var grave = ((der[0] % 12) + 12) % 12;
    var pos = a.intervalos.indexOf((grave - a.raizPc + 12) % 12);
    return ["estado fundamental", "1.ª inversión", "2.ª inversión", "3.ª inversión", "4.ª inversión"][pos] || "posición abierta";
  }

  // Digitación orientativa, deducida de la forma real del voicing.
  function digitacion(der) {
    if (!der || !der.length) return "";
    if (der.length >= 5) return "Der. 1-2-3-4-5 · Izq. 5";
    if (der.length === 4) return "Der. 1-2-3-5 · Izq. 5";
    if (der.length === 3) return (der[1] - der[0] <= 4 && der[2] - der[1] <= 4 ? "Der. 1-3-5" : "Der. 1-2-5") + " · Izq. 5";
    return "Der. 1-5 · Izq. 5";
  }

  // Resuelve una progresión entera encadenando los voicings por conducción de voces.
  // acordes: ["C","G",...]   fijos (opcional): [{izq:["C3"],der:["E4",...]}, ...]
  function resolverProgresion(acordes, fijos) {
    var previo = null;
    return acordes.map(function (cif, i) {
      var a = acorde(cif);
      var fijo = fijos && fijos[i];
      var der, izq;
      if (fijo && fijo.der && fijo.der.length) {
        der = fijo.der.map(aMidi).filter(function (x) { return x != null; });
        izq = (fijo.izq || []).map(aMidi).filter(function (x) { return x != null; });
      } else if (a) {
        der = voicingDerecha(a, previo);
        izq = voicingIzquierda(a);
      } else {
        der = []; izq = [];
      }
      previo = der;
      return {
        cifrado: cif,
        acorde: a,
        der: der,
        izq: izq,
        posicion: a ? inversion(a, der) : "",
        digitacion: digitacion(der)
      };
    });
  }

  global.Teoria = {
    LETRAS: LETRAS, LATIN: LATIN, SEMI: SEMI,
    aMidi: aMidi, aNota: aNota, nombreNota: nombreNota, esNegra: esNegra,
    acorde: acorde, describeAcorde: describeAcorde,
    deletrearAcorde: deletrearAcorde, nombreEnAcorde: nombreEnAcorde,
    resolverProgresion: resolverProgresion,
    voicingDerecha: voicingDerecha, voicingIzquierda: voicingIzquierda
  };
})(window);
