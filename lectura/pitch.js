/* pitch.js — detección de tono en el navegador (autocorrelación normalizada).
   Sin dependencias ni red: el audio del micrófono nunca sale del dispositivo.
   Expone window.Tono. */
(function (global) {
  "use strict";

  var TAMANO = 4096;      // ~93 ms: más resolución en los graves sin latencia molesta
  var FREQ_MIN = 55;      // la1
  var FREQ_MAX = 2100;    // do7

  /* ---------- núcleo: una ventana de audio -> una frecuencia ---------- */

  function analizar(buf, sr, umbralRuido) {
    var n = buf.length, i, j, suma = 0;

    for (i = 0; i < n; i++) suma += buf[i] * buf[i];
    var rms = Math.sqrt(suma / n);
    if (rms < umbralRuido) return { freq: -1, claridad: 0, rms: rms };

    var lagMin = Math.max(2, Math.floor(sr / FREQ_MAX));
    var lagMax = Math.min(Math.floor(sr / FREQ_MIN), Math.floor(n / 2));
    if (lagMax <= lagMin) return { freq: -1, claridad: 0, rms: rms };

    // Autocorrelación normalizada (NSDF): inmune al volumen, buena contra el ruido.
    // La energía de cada desfase sale de sumas acumuladas, así el coste queda en
    // una multiplicación por muestra y desfase en vez de tres.
    var acum = new Float64Array(n + 1);
    for (i = 0; i < n; i++) acum[i + 1] = acum[i] + buf[i] * buf[i];

    var nsdf = new Float32Array(lagMax + 2);

    for (var lag = 0; lag <= lagMax; lag++) {
      var ac = 0, tope = n - lag;
      for (j = 0; j < tope; j++) ac += buf[j] * buf[j + lag];
      var energia = acum[tope] + (acum[n] - acum[lag]);
      nsdf[lag] = energia > 0 ? (2 * ac) / energia : 0;
    }

    // Máximos clave: el mayor valor de cada tramo positivo del NSDF. Quedarse con
    // el máximo global daría el periodo doble o triple, que puntúa igual de bien;
    // hay que quedarse con el PRIMER tramo que ya es lo bastante bueno.
    var p = 0;
    while (p <= lagMax && nsdf[p] > 0) p++;          // el tramo pegado a lag 0 no cuenta

    var picos = [], cima, cimaPos;
    while (p <= lagMax) {
      while (p <= lagMax && nsdf[p] <= 0) p++;
      cima = -1; cimaPos = -1;
      while (p <= lagMax && nsdf[p] > 0) {
        if (nsdf[p] > cima) { cima = nsdf[p]; cimaPos = p; }
        p++;
      }
      if (cimaPos >= lagMin) picos.push([cimaPos, cima]);
    }

    if (!picos.length) return { freq: -1, claridad: 0, rms: rms };

    var techo = 0;
    picos.forEach(function (x) { if (x[1] > techo) techo = x[1]; });

    var elegido = picos[0];
    for (i = 0; i < picos.length; i++) {
      if (picos[i][1] >= techo * 0.9) { elegido = picos[i]; break; }
    }

    var mejorLag = elegido[0], mejorVal = elegido[1];
    if (mejorVal <= 0) return { freq: -1, claridad: 0, rms: rms };

    // Interpolación parabólica para afinar el periodo entre muestras.
    var lagFino = mejorLag;
    if (mejorLag > lagMin && mejorLag < lagMax) {
      var y1 = nsdf[mejorLag - 1], y2 = nsdf[mejorLag], y3 = nsdf[mejorLag + 1];
      var d = 2 * (2 * y2 - y1 - y3);
      if (d !== 0) lagFino = mejorLag + (y3 - y1) / d;
    }

    var freq = sr / lagFino;
    if (freq < FREQ_MIN || freq > FREQ_MAX) return { freq: -1, claridad: mejorVal, rms: rms };
    return { freq: freq, claridad: mejorVal, rms: rms };
  }

  function aMidiExacto(freq) { return 69 + 12 * Math.log2(freq / 440); }

  /* ---------- decisor: cuándo hay una nota nueva ----------

     Escuchar un piano real no es un problema de medir la frecuencia, es un
     problema de decidir CUÁNDO hay una nota nueva. Una cuerda decae despacio y
     una sala nunca queda en silencio de verdad, así que esperar un hueco de
     silencio entre notas no funciona: después de la primera nota ya no vuelve a
     dispararse nada.

     Lo que sí marca una nota nueva es el ATAQUE: el salto brusco de energía del
     martillo al golpear. El decisor se "arma" con un ataque o con un silencio, y
     dispara cuando varias ventanas coinciden en la misma nota. Una nota distinta
     dispara aunque no haya ataque (tocar ligado); la misma nota repetida
     necesita un ataque nuevo.

     Va aparte del micrófono a propósito: así esta lógica, que es la parte
     delicada, se puede probar dándole secuencias de medidas sin audio real. */

  function crearDecisor(opciones) {
    var opts = Object.assign({
      claridadMinima: 0.55,
      umbralRuido: 0.010,      // suelo mínimo; el de verdad se mide en la sala
      framesEstables: 3,       // ventanas que deben coincidir para dar la nota por buena
      msCalibrado: 800,
      minMuestras: 5
    }, opciones || {});

    var MAX_HISTORIAL = 7, MAX_RMS = 8;

    var historial = [], rmsReciente = [];
    var armado = true, ultimaEmitida = null, ultimoAtaque = -1e9;
    var piso = opts.umbralRuido;
    var calibrando = true, finCalibrado = null, ambiente = [];

    // Tras un ataque no se admite otro durante un rato. Sin esto la media móvil
    // tarda unas ventanas en alcanzar el nivel nuevo y el mismo golpe se detecta
    // tres o cuatro veces seguidas, borrando el historial cada vez e impidiendo
    // que llegue a juntarse la mayoría.
    var MS_REFRACTARIO = 120;

    function reiniciar() {
      historial = []; rmsReciente = []; armado = true;
      ultimaEmitida = null; ultimoAtaque = -1e9;
    }

    /* Tras acertar o fallar. Ojo con el matiz: NO se rearma sin más. La nota que
       se acaba de consumir sigue sonando varios segundos, así que rearmar a
       secas la volvía a dar por buena una y otra vez. Lo que se hace es olvidar
       el historial y quedarse esperando: un golpe nuevo, un silencio, o una nota
       distinta. Se conserva `ultimaEmitida` justo para eso. */
    function rearmar() { historial = []; armado = false; }

    function empezarCalibrado(ahora) {
      calibrando = true;
      ambiente = [];
      finCalibrado = ahora + opts.msCalibrado;
      reiniciar();
    }

    // La nota más repetida del historial, si repite lo suficiente.
    function votar() {
      if (historial.length < opts.framesEstables) return null;
      var cuenta = {}, mejor = null, mejorN = 0;
      historial.forEach(function (h) {
        cuenta[h.midi] = (cuenta[h.midi] || 0) + 1;
        if (cuenta[h.midi] > mejorN) { mejorN = cuenta[h.midi]; mejor = h.midi; }
      });
      if (mejorN < opts.framesEstables) return null;
      var votos = historial.filter(function (h) { return h.midi === mejor; });
      var cent = votos.reduce(function (a, h) { return a + h.cent; }, 0) / votos.length;
      var clar = votos.reduce(function (a, h) { return a + h.clar; }, 0) / votos.length;
      return { midi: mejor, cent: Math.round(cent), clar: clar };
    }

    // Un ataque es un salto de energía respecto a las ventanas anteriores: separa
    // "ha sonado una nota nueva" de "sigue sonando la de antes".
    function hayAtaque(rms, ahora) {
      if (ahora - ultimoAtaque < MS_REFRACTARIO) return false;
      if (rmsReciente.length < 3) return false;
      var previas = rmsReciente.slice(0, -1);
      var media = previas.reduce(function (a, b) { return a + b; }, 0) / previas.length;
      return rms > piso * 1.6 && rms > media * 1.8;
    }

    /* Procesa una medida. Devuelve siempre el estado en vivo para la interfaz, y
       `emitida` con la nota sólo en el instante en que se da por buena. */
    function procesar(medida, ahora) {
      ahora = ahora == null ? Date.now() : ahora;
      var rms = medida.rms, freq = medida.freq, claridad = medida.claridad;

      if (calibrando) {
        if (finCalibrado === null) finCalibrado = ahora + opts.msCalibrado;
        ambiente.push(rms);
        if (ahora >= finCalibrado && ambiente.length >= opts.minMuestras) {
          var orden = ambiente.slice().sort(function (a, b) { return a - b; });
          piso = Math.max(opts.umbralRuido, (orden[Math.floor(orden.length * 0.9)] || 0) * 2.6);
          calibrando = false;
          return { fase: "listo", rms: rms, midi: null, cent: null, emitida: null };
        }
        return { fase: "calibrando", rms: rms, midi: null, cent: null, emitida: null };
      }

      rmsReciente.push(rms);
      if (rmsReciente.length > MAX_RMS) rmsReciente.shift();

      if (hayAtaque(rms, ahora)) {
        ultimoAtaque = ahora;
        armado = true;
        historial = [];
      }

      if (rms < piso) {
        historial = []; armado = true; ultimaEmitida = null;
        return { fase: "silencio", rms: rms, midi: null, cent: null, emitida: null };
      }

      if (freq < 0 || claridad < opts.claridadMinima) {
        return { fase: "confuso", rms: rms, midi: null, cent: null, emitida: null };
      }

      var exacto = aMidiExacto(freq);
      var midi = Math.round(exacto);
      var cent = Math.round((exacto - midi) * 100);

      historial.push({ midi: midi, cent: cent, clar: claridad });
      if (historial.length > MAX_HISTORIAL) historial.shift();

      var voto = votar();
      var emitida = null;

      // Dispara si venimos de un ataque o de un silencio, o si la nota es otra
      // distinta de la última (tocar ligado, sin levantar del todo).
      if (voto && (armado || voto.midi !== ultimaEmitida)) {
        ultimaEmitida = voto.midi;
        armado = false;
        historial = [];
        emitida = voto;
      }

      return { fase: "oyendo", rms: rms, midi: midi, cent: cent, emitida: emitida };
    }

    return {
      procesar: procesar,
      rearmar: rearmar,
      reiniciar: reiniciar,
      empezarCalibrado: empezarCalibrado,
      calibrando: function () { return calibrando; },
      piso: function () { return piso; },
      ajustar: function (cambios) { Object.assign(opts, cambios || {}); }
    };
  }

  /* ---------- detector: micrófono + decisor ---------- */

  function crear(opciones) {
    var opts = Object.assign({
      claridadMinima: 0.55,
      umbralRuido: 0.010,
      framesEstables: 3,
      alDetectar: null,        // (midi, centesimas, claridad)
      alNivel: null,           // (rms, midiEnVivo|null, centesimas|null)
      alEstado: null           // (estado, mensaje)
    }, opciones || {});

    var ctx = null, stream = null, fuente = null, analizador = null;
    var buffer = null, corriendo = false, temporizador = null;
    var decisor = null;

    function estado(e, msg) { if (opts.alEstado) opts.alEstado(e, msg); }

    function iniciar() {
      if (corriendo) return Promise.resolve(true);

      if (!global.isSecureContext) {
        estado("inseguro", "El micrófono sólo funciona sobre HTTPS o en localhost.");
        return Promise.resolve(false);
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        estado("no-soportado", "Este navegador no permite usar el micrófono.");
        return Promise.resolve(false);
      }

      estado("pidiendo", "Pidiendo permiso para usar el micrófono\u2026");

      return navigator.mediaDevices.getUserMedia({
        audio: {
          // Los tres procesados del navegador destrozan la afinación y el
          // sostenido de un piano: hay que pedirlos apagados.
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      }).then(function (s) {
        stream = s;
        var AC = global.AudioContext || global.webkitAudioContext;
        ctx = new AC();
        if (ctx.state === "suspended") ctx.resume();
        fuente = ctx.createMediaStreamSource(stream);
        analizador = ctx.createAnalyser();
        analizador.fftSize = TAMANO;
        analizador.smoothingTimeConstant = 0;
        fuente.connect(analizador);
        buffer = new Float32Array(analizador.fftSize);

        decisor = crearDecisor({
          claridadMinima: opts.claridadMinima,
          umbralRuido: opts.umbralRuido,
          framesEstables: opts.framesEstables
        });
        decisor.empezarCalibrado(Date.now());

        corriendo = true;
        estado("calibrando", "Midiendo el ruido de la sala\u2026 no toques nada todavía.");
        arrancarBucle();
        return true;
      }).catch(function (e) {
        var msg = e && e.name === "NotAllowedError"
          ? "No diste permiso para el micrófono."
          : e && e.name === "NotFoundError"
            ? "No se encontró ningún micrófono conectado."
            : "No se pudo abrir el micrófono (" + (e && e.name ? e.name : e) + ").";
        estado("error", msg);
        return false;
      });
    }

    function detener() {
      corriendo = false;
      clearInterval(temporizador);
      temporizador = null;
      if (fuente) { try { fuente.disconnect(); } catch (e) { /* ya desconectado */ } }
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      if (ctx) { try { ctx.close(); } catch (e) { /* ya cerrado */ } }
      ctx = stream = fuente = analizador = null;
      decisor = null;
      estado("detenido", "Micrófono apagado.");
    }

    var PERIODO_MS = 30;

    function arrancarBucle() {
      clearInterval(temporizador);
      temporizador = setInterval(bucle, PERIODO_MS);
    }

    function bucle() {
      if (!corriendo || !decisor) return;
      analizador.getFloatTimeDomainData(buffer);

      var medida = analizar(buffer, ctx.sampleRate, 0);   // el suelo lo pone el decisor
      var res = decisor.procesar(medida, Date.now());

      if (res.fase === "listo") estado("escuchando", "Escuchando. Toca la nota en tu piano.");

      if (opts.alNivel) opts.alNivel(res.rms, res.midi, res.cent);

      if (res.emitida && opts.alDetectar) {
        opts.alDetectar(res.emitida.midi, res.emitida.cent, res.emitida.clar);
      }
    }

    return {
      iniciar: iniciar,
      detener: detener,
      rearmar: function () { if (decisor) decisor.rearmar(); },
      activo: function () { return corriendo; },
      escuchando: function () { return corriendo && decisor && !decisor.calibrando(); },
      piso: function () { return decisor ? decisor.piso() : opts.umbralRuido; },
      ajustar: function (cambios) {
        Object.assign(opts, cambios || {});
        if (decisor) decisor.ajustar(cambios);
      }
    };
  }

  global.Tono = { crear: crear, crearDecisor: crearDecisor, analizar: analizar, aMidiExacto: aMidiExacto };
})(window);
