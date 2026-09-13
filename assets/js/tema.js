/* tema.js — modo claro y modo oscuro. Expone window.Tema.

   El tema se aplica en el <head> con un script en línea (ver las páginas) para
   que no haya un parpadeo de color antes de que cargue este archivo. Aquí sólo
   queda la lógica de cambiarlo y recordarlo. */
(function (global) {
  "use strict";

  var CLAVE = "tema";                 // se guarda vía Prefs -> musicar:tema
  var MODOS = ["auto", "claro", "oscuro"];

  var ETIQUETAS = {
    auto: { icono: "◐", texto: "Automático", titulo: "Tema: automático (sigue al sistema). Pulsa para forzar claro." },
    claro: { icono: "☀", texto: "Claro", titulo: "Tema: claro. Pulsa para pasar a oscuro." },
    oscuro: { icono: "☾", texto: "Oscuro", titulo: "Tema: oscuro. Pulsa para volver a automático." }
  };

  function guardado() {
    var v = global.Prefs ? global.Prefs.leer(CLAVE, "auto") : "auto";
    return MODOS.indexOf(v) >= 0 ? v : "auto";
  }

  function prefiereOscuro() {
    return !!(global.matchMedia && global.matchMedia("(prefers-color-scheme: dark)").matches);
  }

  // El modo elegido puede ser "auto"; esto devuelve el que se está pintando.
  function efectivo(modo) {
    var m = modo || guardado();
    if (m === "auto") return prefiereOscuro() ? "oscuro" : "claro";
    return m;
  }

  function aplicar(modo) {
    var m = MODOS.indexOf(modo) >= 0 ? modo : "auto";
    document.documentElement.dataset.tema = efectivo(m);
    document.documentElement.dataset.temaModo = m;
    if (global.Prefs) global.Prefs.guardar(CLAVE, m);
    pintarBoton(m);
    avisar(m);
  }

  function alternar() {
    var i = MODOS.indexOf(guardado());
    aplicar(MODOS[(i + 1) % MODOS.length]);
  }

  var oyentes = [];
  function alCambiar(fn) { oyentes.push(fn); }
  function avisar(m) {
    oyentes.forEach(function (fn) {
      try { fn(efectivo(m), m); } catch (e) { /* un oyente roto no para el resto */ }
    });
  }

  var boton = null;

  function pintarBoton(m) {
    if (!boton) return;
    var e = ETIQUETAS[m] || ETIQUETAS.auto;
    boton.querySelector(".tema-icono").textContent = e.icono;
    boton.querySelector(".tema-texto").textContent = e.texto;
    boton.title = e.titulo;
    boton.setAttribute("aria-label", e.titulo);
  }

  function crearBoton() {
    boton = document.createElement("button");
    boton.type = "button";
    boton.className = "tema-boton";
    boton.innerHTML = '<span class="tema-icono" aria-hidden="true"></span><span class="tema-texto"></span>';
    boton.addEventListener("click", alternar);
    pintarBoton(guardado());
    return boton;
  }

  // Si el usuario deja el tema en automático, seguir los cambios del sistema en vivo.
  if (global.matchMedia) {
    var mq = global.matchMedia("(prefers-color-scheme: dark)");
    var alCambiarSistema = function () {
      if (guardado() === "auto") aplicar("auto");
    };
    if (mq.addEventListener) mq.addEventListener("change", alCambiarSistema);
    else if (mq.addListener) mq.addListener(alCambiarSistema);
  }

  global.Tema = {
    aplicar: aplicar,
    alternar: alternar,
    actual: function () { return efectivo(); },
    modo: guardado,
    crearBoton: crearBoton,
    alCambiar: alCambiar
  };
})(window);
