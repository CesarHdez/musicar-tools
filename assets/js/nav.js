/* nav.js — cabecera común. Cada página declara data-pagina en <body>. */
(function () {
  "use strict";

  var PAGINAS = [
    { id: "inicio", texto: "Inicio", href: "" },
    { id: "lectura", texto: "Lectura", href: "lectura/" },
    { id: "progresion", texto: "Progresión", href: "progresion/" }
  ];

  function montar() {
    var actual = document.body.dataset.pagina || "inicio";
    // Las páginas de herramienta viven un nivel por debajo de la raíz.
    var base = actual === "inicio" ? "./" : "../";

    var header = document.createElement("header");
    header.className = "site-header";

    var marca = document.createElement("a");
    marca.className = "marca";
    marca.href = base;

    // El logo. Manda assets/img/logo.svg o .png si existen; si no, el dibujo
    // de respaldo. En la cabecera va sin texto dentro: a 34 px no se leería, y
    // el nombre ya lo pone la tipografía justo al lado.
    var marcaCaja = document.createElement("span");
    marcaCaja.className = "marca-icono";
    marcaCaja.setAttribute("aria-hidden", "true");
    if (window.Marca) window.Marca.pintar(marcaCaja, { tam: 34, base: base });

    var texto = document.createElement("span");
    texto.className = "marca-texto";
    texto.innerHTML = '<span class="marca-sala">Sala</span><span class="marca-musicar">Musicar</span>';

    marca.appendChild(marcaCaja);
    marca.appendChild(texto);

    var nav = document.createElement("nav");
    nav.className = "site-nav";
    nav.setAttribute("aria-label", "Secciones");

    PAGINAS.forEach(function (p) {
      var a = document.createElement("a");
      a.href = base + p.href;
      a.textContent = p.texto;
      if (p.id === actual) a.setAttribute("aria-current", "page");
      nav.appendChild(a);
    });

    if (window.Tema) nav.appendChild(window.Tema.crearBoton());

    header.appendChild(marca);
    header.appendChild(nav);
    document.body.insertBefore(header, document.body.firstChild);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", montar);
  } else {
    montar();
  }
})();
