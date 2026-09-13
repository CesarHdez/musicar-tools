/* marca.js — el logo de la sala. Expone window.Marca.

   MANDA EL ARCHIVO REAL. Si existe alguno de estos, se usa ese y nada más:

       assets/img/logo.svg     (preferido: vectorial, nítido a cualquier tamaño)
       assets/img/logo.png

   Sólo si no hay ninguno se dibuja el respaldo vectorial de más abajo, que es
   una reconstrucción aproximada y está para que el sitio no salga sin marca.

   El respaldo se genera desde JS (y no como <img>) para que herede los colores
   del tema: el logo es monocromo, así que se invierte entre modos; sobre página
   clara un disco marfil desaparecería. */
(function (global) {
  "use strict";

  var CANDIDATOS = ["assets/img/logo.svg", "assets/img/logo.png"];

  /* ---------- respaldo dibujado ---------- */

  // Teclado estilizado: ocho teclas blancas con sus cinco negras, en la misma
  // disposición real de un piano (no hay negra entre mi–fa ni entre si–do).
  function teclado() {
    var blancas = "", negras = "", i;
    var x0 = 28, ancho = 8, alto = 30, y0 = 24;

    blancas += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (ancho * 8) + '" height="' + alto +
               '" rx="2" fill="none" stroke="var(--marca-tinta)" stroke-width="2.4"/>';
    for (i = 1; i < 8; i++) {
      blancas += '<line x1="' + (x0 + i * ancho) + '" y1="' + y0 +
                 '" x2="' + (x0 + i * ancho) + '" y2="' + (y0 + alto) +
                 '" stroke="var(--marca-tinta)" stroke-width="1.6"/>';
    }
    [1, 2, 4, 5, 6].forEach(function (k) {
      negras += '<rect x="' + (x0 + k * ancho - 2.6) + '" y="' + (y0 - 0.5) +
                '" width="5.2" height="18" rx="1.4" fill="var(--marca-tinta)"/>';
    });
    return '<g transform="rotate(-7 60 39)">' + blancas + negras + '</g>';
  }

  function envoltorio(contenido, tam) {
    return '<svg class="marca-svg" viewBox="0 0 120 120" width="' + tam + '" height="' + tam + '" ' +
           'role="img" aria-label="Sala Musicar" xmlns="http://www.w3.org/2000/svg">' +
           '<circle cx="60" cy="60" r="60" fill="var(--marca-disco)"/>' +
           contenido + '</svg>';
  }

  function dibujoIcono(tam) {
    return envoltorio('<g transform="translate(0,14)">' + teclado() + '</g>', tam || 34);
  }

  function dibujoCompleto(tam) {
    var texto =
      '<text x="60" y="82" text-anchor="middle" fill="var(--marca-tinta)" dx="2.3" ' +
      'font-family="Montserrat, system-ui, sans-serif" font-size="10" font-weight="500" ' +
      'letter-spacing="4.6">SALA</text>' +
      '<text x="60" y="103" text-anchor="middle" fill="var(--marca-tinta)" ' +
      'font-family="Montserrat, system-ui, sans-serif" font-size="21" font-weight="800" ' +
      'letter-spacing="0.4">MUSICAR</text>';
    return envoltorio(teclado() + texto, tam || 120);
  }

  /* ---------- búsqueda del archivo real ---------- */

  var encontrado;          // ruta relativa hallada, null si no hay, undefined si no se ha mirado
  var enEspera = [];

  function comprobar(base, indice) {
    if (indice >= CANDIDATOS.length) { resolver(null); return; }
    var ruta = base + CANDIDATOS[indice];
    var img = new Image();
    img.onload = function () { resolver(CANDIDATOS[indice]); };
    img.onerror = function () { comprobar(base, indice + 1); };
    img.src = ruta;
  }

  function resolver(ruta) {
    encontrado = ruta;
    enEspera.forEach(function (fn) { fn(ruta); });
    enEspera = [];
  }

  function buscar(base, cuando) {
    if (encontrado !== undefined) { cuando(encontrado); return; }
    enEspera.push(cuando);
    if (enEspera.length === 1) comprobar(base, 0);
  }

  /* ---------- API ----------
     pintar() mete el logo en un contenedor: primero el archivo real si existe,
     y si no el dibujo de respaldo. `conTexto` decide cuál de los dos respaldos
     se usa; el archivo real se muestra igual en los dos casos, porque el logo
     del usuario ya trae su propio texto dentro. */

  // El tamaño va en el propio elemento: si lo fijara una regla de CSS, el mismo
  // logo no podría salir a 34 px en la cabecera y a 112 px en la portada.
  function dimensionar(el, tam) {
    if (!el) return;
    el.style.width = tam + "px";
    el.style.height = tam + "px";
  }

  function pintar(contenedor, opciones) {
    if (!contenedor) return;
    var opts = opciones || {};
    var tam = opts.tam || 34;
    var base = opts.base || "./";

    contenedor.innerHTML = opts.conTexto ? dibujoCompleto(tam) : dibujoIcono(tam);
    dimensionar(contenedor.firstElementChild, tam);

    buscar(base, function (ruta) {
      if (!ruta) return;                       // no hay archivo: se queda el dibujo
      var img = document.createElement("img");
      img.className = "marca-logo";
      img.src = base + ruta;
      img.alt = "";
      img.width = tam;
      img.height = tam;
      img.setAttribute("aria-hidden", "true");
      dimensionar(img, tam);
      contenedor.innerHTML = "";
      contenedor.appendChild(img);
    });
  }

  global.Marca = {
    pintar: pintar,
    dibujoIcono: dibujoIcono,
    dibujoCompleto: dibujoCompleto,
    archivo: function () { return encontrado; }
  };
})(window);
