/* Prueba de la máquina de decisión del micrófono, sin audio ni temporizadores.
   Simula lo que mide el analizador ventana a ventana cada 30 ms.

   Ejecutar desde la carpeta del proyecto:   node pruebas/decisor.js   */
global.window = {};
require('../lectura/pitch.js');
const T = global.window.Tono;

const PASO = 30;                  // ms entre ventanas
const RUIDO = 0.006;              // ruido de sala
const freqDe = m => 440 * Math.pow(2, (m - 69) / 12);

let fallos = 0;
function comprobar(nombre, cond, detalle) {
  if (cond) console.log('  ok   ' + nombre);
  else { fallos++; console.log('  FALLA ' + nombre + (detalle ? '  -> ' + detalle : '')); }
}

// Construye una secuencia de ventanas: ruido de sala + notas con ataque y decaída
function secuencia(eventos, msTotal) {
  const marcos = [];
  for (let t = 0; t < msTotal; t += PASO) {
    let rms = RUIDO * (0.85 + Math.random() * 0.3);
    let freq = -1, clar = 0.1;
    let mejor = null, mejorAmp = 0;
    for (const e of eventos) {
      if (t < e.t) continue;
      const dt = (t - e.t) / 1000;
      const amp = e.vol * Math.exp(-dt / e.tau);
      if (amp > mejorAmp) { mejorAmp = amp; mejor = e; }
      rms += amp;
    }
    if (mejor && mejorAmp > RUIDO) {
      freq = freqDe(mejor.midi) * (1 + (Math.random() - 0.5) * 0.002);
      clar = Math.min(0.999, 0.55 + 0.45 * Math.min(1, mejorAmp / 0.05));
    }
    marcos.push({ t, rms, freq, claridad: clar });
  }
  return marcos;
}

function correr(eventos, msTotal, opciones, alEmitir) {
  const d = T.crearDecisor(Object.assign({ msCalibrado: 300, minMuestras: 5 }, opciones || {}));
  d.empezarCalibrado(0);
  const emitidas = [];
  for (const m of secuencia(eventos, msTotal)) {
    const r = d.procesar({ rms: m.rms, freq: m.freq, claridad: m.claridad }, m.t);
    if (r.emitida) {
      emitidas.push({ midi: r.emitida.midi, t: m.t });
      if (alEmitir) alEmitir(d, r.emitida, m.t);
    }
  }
  return { emitidas, piso: d.piso() };
}

console.log('\n1) Notas distintas encadenadas, sin ningún silencio entre ellas');
{
  const notas = [60, 64, 67, 72, 55];
  const eventos = notas.map((m, i) => ({ midi: m, t: 400 + i * 900, vol: 0.12, tau: 1.1 }));
  const r = correr(eventos, 400 + notas.length * 900 + 500);
  const secuenciaDetectada = r.emitidas.map(e => e.midi);
  console.log('   tocadas:   ', notas.join(' '));
  console.log('   detectadas:', secuenciaDetectada.join(' '));
  comprobar('detecta las cinco en orden', JSON.stringify(secuenciaDetectada) === JSON.stringify(notas),
            JSON.stringify(secuenciaDetectada));
}

console.log('\n2) La MISMA nota repetida tres veces (necesita ataque nuevo cada vez)');
{
  const eventos = [0, 1, 2].map(i => ({ midi: 62, t: 400 + i * 900, vol: 0.12, tau: 1.1 }));
  const r = correr(eventos, 400 + 3 * 900 + 500);
  console.log('   detectadas:', r.emitidas.map(e => e.midi).join(' '), '(' + r.emitidas.length + ' veces)');
  comprobar('dispara una vez por cada golpe', r.emitidas.length === 3, r.emitidas.length + ' disparos');
}

console.log('\n3) Una nota sostenida NO debe dispararse dos veces');
{
  const r = correr([{ midi: 69, t: 400, vol: 0.14, tau: 6 }], 5000);
  console.log('   disparos:', r.emitidas.length);
  comprobar('sólo dispara una vez', r.emitidas.length === 1, r.emitidas.length + ' disparos');
}

console.log('\n4) Tras fallar, rearmar() permite reintentar la MISMA nota sin silencio');
{
  const eventos = [
    { midi: 60, t: 400, vol: 0.12, tau: 1.2 },   // intento fallido
    { midi: 60, t: 1300, vol: 0.12, tau: 1.2 }   // reintento con la misma nota
  ];
  const d = T.crearDecisor({ msCalibrado: 300, minMuestras: 5 });
  d.empezarCalibrado(0);
  const emitidas = [];
  for (const m of secuencia(eventos, 2600)) {
    const r = d.procesar({ rms: m.rms, freq: m.freq, claridad: m.claridad }, m.t);
    if (r.emitida) { emitidas.push(r.emitida.midi); d.rearmar(); }   // como hace la app al fallar
  }
  console.log('   detectadas:', emitidas.join(' '));
  comprobar('acepta el reintento de la misma nota', emitidas.length === 2, emitidas.length + ' disparos');
}

console.log('\n5) El ruido de sala solo no dispara nada');
{
  const r = correr([], 3000);
  comprobar('cero disparos con sala en silencio', r.emitidas.length === 0, r.emitidas.length + ' disparos');
  console.log('   suelo de ruido calculado:', r.piso.toFixed(4), '(ruido de sala ~' + RUIDO + ')');
  comprobar('el suelo queda por encima del ruido', r.piso > RUIDO);
}

console.log('\n6) Sala ruidosa: el suelo se adapta y sigue detectando');
{
  const RUIDO_ALTO = 0.02;
  const original = RUIDO;
  // regenerar con más ruido
  const marcos = [];
  const eventos = [{ midi: 64, t: 600, vol: 0.15, tau: 1.2 }, { midi: 71, t: 1600, vol: 0.15, tau: 1.2 }];
  for (let t = 0; t < 2800; t += PASO) {
    let rms = RUIDO_ALTO * (0.85 + Math.random() * 0.3);
    let freq = -1, clar = 0.1, mejor = null, mejorAmp = 0;
    for (const e of eventos) {
      if (t < e.t) continue;
      const amp = e.vol * Math.exp(-((t - e.t) / 1000) / e.tau);
      if (amp > mejorAmp) { mejorAmp = amp; mejor = e; }
      rms += amp;
    }
    if (mejor && mejorAmp > RUIDO_ALTO) {
      freq = freqDe(mejor.midi);
      clar = Math.min(0.999, 0.55 + 0.45 * Math.min(1, mejorAmp / 0.05));
    }
    marcos.push({ t, rms, freq, claridad: clar });
  }
  const d = T.crearDecisor({ msCalibrado: 300, minMuestras: 5 });
  d.empezarCalibrado(0);
  const emitidas = [];
  for (const m of marcos) {
    const r = d.procesar({ rms: m.rms, freq: m.freq, claridad: m.claridad }, m.t);
    if (r.emitida) emitidas.push(r.emitida.midi);
  }
  console.log('   suelo calculado:', d.piso().toFixed(4), '(ruido de sala ' + RUIDO_ALTO + ')');
  console.log('   detectadas:', emitidas.join(' '));
  comprobar('detecta las dos pese al ruido', JSON.stringify(emitidas) === JSON.stringify([64, 71]),
            JSON.stringify(emitidas));
}

console.log('\n7) Ventanas sueltas erróneas no cuelan (hace falta mayoría)');
{
  const d = T.crearDecisor({ msCalibrado: 0, minMuestras: 1, framesEstables: 3 });
  d.empezarCalibrado(0);
  let t = 0;
  for (let i = 0; i < 6; i++) d.procesar({ rms: 0.004, freq: -1, claridad: 0 }, t += PASO);
  // una nota buena mezclada con lecturas erráticas
  const patron = [60, 48, 60, 72, 60, 60];
  const emitidas = [];
  for (const m of patron) {
    const r = d.procesar({ rms: 0.10, freq: freqDe(m), claridad: 0.9 }, t += PASO);
    if (r.emitida) emitidas.push(r.emitida.midi);
  }
  console.log('   lecturas:', patron.join(' '), '-> emitida:', emitidas.join(' ') || '(ninguna)');
  comprobar('gana la mayoría, no una lectura suelta',
            emitidas.length === 1 && emitidas[0] === 60, JSON.stringify(emitidas));
}

console.log('\n' + (fallos === 0 ? 'TODO CORRECTO' : fallos + ' PRUEBAS FALLIDAS'));
process.exit(fallos ? 1 : 0);
