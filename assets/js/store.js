/* store.js — preferencias que sobreviven al cierre del navegador. Expone window.Prefs. */
(function (global) {
  "use strict";

  var PREFIJO = "musicar:";

  function disponible() {
    try {
      global.localStorage.setItem(PREFIJO + "_t", "1");
      global.localStorage.removeItem(PREFIJO + "_t");
      return true;
    } catch (e) { return false; }
  }

  var ok = disponible();

  function leer(clave, pordefecto) {
    if (!ok) return pordefecto;
    try {
      var v = global.localStorage.getItem(PREFIJO + clave);
      return v === null ? pordefecto : JSON.parse(v);
    } catch (e) { return pordefecto; }
  }

  function guardar(clave, valor) {
    if (!ok) return;
    try { global.localStorage.setItem(PREFIJO + clave, JSON.stringify(valor)); } catch (e) { /* cuota llena */ }
  }

  function borrar(clave) {
    if (!ok) return;
    try { global.localStorage.removeItem(PREFIJO + clave); } catch (e) { /* ignorar */ }
  }

  global.Prefs = { leer: leer, guardar: guardar, borrar: borrar, disponible: ok };
})(window);
