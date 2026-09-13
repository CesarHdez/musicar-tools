/* audio.js — piano sintetizado, compartido por las dos herramientas.
   Expone window.Audio2. (No se llama "Audio" para no pisar el constructor nativo.)

   No usa samples: el sonido se arma con síntesis aditiva imitando lo que hace
   que una cuerda de piano suene a piano y no a sintetizador:
     · parciales inarmónicos (la cuerda real es rígida y estira los armónicos),
     · cada parcial se apaga más rápido cuanto más agudo es,
     · un golpe de martillo muy corto al principio,
     · un filtro que se va cerrando mientras la nota se apaga,
     · notas graves que duran mucho más que las agudas. */
(function (global) {
  "use strict";

  var ac = null, salida = null, ruido = null;

  function ctx() {
    if (!ac) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();

      // Compresor suave al final: evita que un acorde de cinco voces sature.
      var comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 3;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;

      salida = ac.createGain();
      salida.gain.value = 0.85;
      salida.connect(comp);
      comp.connect(ac.destination);
    }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }

  function freq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  function bufferRuido(a) {
    if (ruido) return ruido;
    var n = Math.floor(a.sampleRate * 0.12);
    ruido = a.createBuffer(1, n, a.sampleRate);
    var d = ruido.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return ruido;
  }

  // Un la grave dura muchísimo; un la sobreagudo, poco más de medio segundo.
  function duracionNatural(midi) {
    return Math.max(0.65, Math.min(7, 9 * Math.pow(2, -(midi - 21) / 30)));
  }

  function nota(midi, opts) {
    opts = opts || {};
    var a = ctx();
    if (!a) return;

    var t = opts.cuando == null ? a.currentTime + 0.02 : opts.cuando;
    var vel = Math.max(0.15, Math.min(1, opts.velocidad == null ? 0.8 : opts.velocidad));
    var vol = (opts.volumen == null ? 0.22 : opts.volumen) * (0.55 + 0.45 * vel);
    var dur = opts.duracion == null ? duracionNatural(midi) : opts.duracion;
    var f0 = freq(midi);
    var nyquist = a.sampleRate / 2;

    var voz = a.createGain();
    voz.gain.value = vol;

    // El filtro arranca abierto (el golpe es brillante) y se cierra al apagarse.
    var filtro = a.createBiquadFilter();
    filtro.type = "lowpass";
    filtro.Q.value = 0.6;
    var brilloIni = Math.max(900, Math.min(nyquist * 0.9, f0 * (9 + 12 * vel)));
    var brilloFin = Math.max(600, Math.min(brilloIni, f0 * 3.2));
    filtro.frequency.setValueAtTime(brilloIni, t);
    filtro.frequency.exponentialRampToValueAtTime(brilloFin, t + Math.max(0.12, dur * 0.6));

    voz.connect(filtro);
    filtro.connect(salida);

    // Inarmonicidad: los parciales no caen en múltiplos exactos, se estiran.
    var B = 0.0006 * Math.pow(2, (midi - 60) / 26);
    var maxParciales = 12;

    for (var n = 1; n <= maxParciales; n++) {
      var fn = f0 * n * Math.sqrt(1 + B * n * n);
      if (fn > nyquist * 0.92) break;

      // Amplitud descendente, con los pares algo más flojos (suena más a cuerda).
      var amp = Math.pow(n, -1.35) * (n % 2 === 0 ? 0.78 : 1);
      amp *= 0.22 + 0.78 * vel;
      if (amp < 0.0015) break;

      // Clave del timbre: los parciales agudos se apagan mucho antes.
      var decn = Math.max(0.08, dur / (1 + 0.55 * (n - 1)));

      // Ataque lineal, no exponencial: una exponencial desde casi cero se pasa
      // medio recorrido abajo del todo y el golpe del piano pierde el filo.
      var g = a.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.0015 + n * 0.00025);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decn);

      var o = a.createOscillator();
      o.type = "sine";
      o.frequency.value = fn;
      o.detune.value = (Math.random() - 0.5) * 3;
      o.connect(g);
      g.connect(voz);
      o.start(t);
      o.stop(t + decn + 0.05);
    }

    // Golpe del martillo: ruido muy corto, sin él el ataque suena a órgano.
    var mart = a.createBufferSource();
    mart.buffer = bufferRuido(a);
    var bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = Math.max(700, Math.min(5200, f0 * 7));
    bp.Q.value = 0.8;
    var gm = a.createGain();
    gm.gain.setValueAtTime(0, t);
    gm.gain.linearRampToValueAtTime(0.16 * vel, t + 0.001);
    gm.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    mart.connect(bp); bp.connect(gm); gm.connect(voz);
    mart.start(t);
    mart.stop(t + 0.12);
  }

  // Ataca un acorde. La izquierda pesa algo más y la derecha entra con un
  // arpegiado mínimo, como cuando la mano no cae perfectamente plana.
  function acorde(izq, der, opts) {
    opts = opts || {};
    var a = ctx();
    if (!a) return;
    var t = opts.cuando == null ? a.currentTime + 0.02 : opts.cuando;
    var dur = opts.duracion;

    (izq || []).forEach(function (m) {
      nota(m, { cuando: t, duracion: dur, volumen: 0.2, velocidad: 0.72 });
    });
    (der || []).forEach(function (m, i) {
      nota(m, { cuando: t + i * 0.011, duracion: dur, volumen: 0.16, velocidad: 0.8 });
    });
  }

  function ahora() { var a = ctx(); return a ? a.currentTime : 0; }
  function despertar() { ctx(); }

  global.Audio2 = {
    nota: nota, acorde: acorde, ahora: ahora, despertar: despertar,
    ctx: ctx, duracionNatural: duracionNatural
  };
})(window);
