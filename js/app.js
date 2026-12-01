/* =====================================================================
   DB HCRuiz — Lógica interactiva de la landing
   - Tablas relacionales con resaltado de relaciones
   - Pestañas de tipos NoSQL
   - Buscador semántico (API Java /api/search, con respaldo local)
   - Simulador RAG paso a paso (API Java /api/rag, con respaldo local)
   ===================================================================== */
(() => {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- Navegación: progreso y aparición al desplazarse ---------- */
  const progreso = $("#progreso");
  window.addEventListener("scroll", () => {
    const h = document.documentElement;
    progreso.style.width = (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100 + "%";
  }, { passive: true });

  const enlaces = $$(".nav__enlaces a");
  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => {
      if (e.isIntersecting) e.target.classList.add("visible");
    });
  }, { threshold: 0.12 });
  $$(".revelar").forEach((el) => observador.observe(el));

  const obsSecciones = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => {
      if (e.isIntersecting) {
        enlaces.forEach((a) => a.classList.toggle("activo", a.getAttribute("href") === "#" + e.target.id));
      }
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  $$("section[id]").forEach((s) => obsSecciones.observe(s));

  /* ---------- Efectos 3D ---------- */
  const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Puntos de la capa vectorial (dispersos de forma determinista)
  $("#puntos-mini").innerHTML = Array.from({ length: 14 }, (_, i) =>
    `<i style="left:${(i * 37) % 92}%;top:${(i * 53) % 88}%"></i>`).join("");

  // Pila de capas: gira siguiendo el cursor
  const pila = $("#pila3d"), escena = $("#pila3d-escena");
  if (!sinMovimiento) {
    pila.addEventListener("mousemove", (e) => {
      const r = pila.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      escena.style.transform = `rotateX(${58 - y * 20}deg) rotateZ(${-38 + x * 30}deg)`;
    });
    pila.addEventListener("mouseleave", () => { escena.style.transform = ""; });
  }

  // Inclinación de tarjetas de vidrio y brillo que sigue al cursor
  function inclinar(el, max) {
    if (sinMovimiento) return;
    el.addEventListener("mousemove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${(x - 0.5) * max}deg`);
      el.style.setProperty("--rx", `${(0.5 - y) * max}deg`);
      el.style.setProperty("--mx", `${x * 100}%`);
      el.style.setProperty("--my", `${y * 100}%`);
    });
    el.addEventListener("mouseleave", () => {
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    });
  }
  $$(".tarjeta").forEach((t) => inclinar(t, 12));
  inclinar($(".mapa"), 6);

  /* =====================================================================
     II. RELACIONAL
     ===================================================================== */
  const BD = {
    Clientes: {
      columnas: [["id", "pk"], ["nombre"], ["ciudad"]],
      filas: [[1, "Lucía Moreno", "Valencia"], [2, "Andrés Ríos", "Atenas"], [3, "Sofía Vidal", "Nápoles"]],
    },
    Pedidos: {
      columnas: [["id", "pk"], ["id_cliente", "fk"], ["id_producto", "fk"], ["cantidad"], ["fecha"]],
      filas: [
        [101, 1, 12, 2, "2026-03-04"],
        [102, 2, 11, 1, "2026-03-06"],
        [103, 1, 13, 5, "2026-03-11"],
        [104, 3, 12, 1, "2026-03-15"],
      ],
    },
    Productos: {
      columnas: [["id", "pk"], ["nombre"], ["precio"]],
      filas: [[11, "Aceite de oliva", "$180"], [12, "Cerámica artesanal", "$650"], [13, "Jabón de laurel", "$95"]],
    },
  };

  const contTablas = $("#tablas-relacionales");
  contTablas.innerHTML = Object.entries(BD).map(([nombre, t]) => `
    <div class="tabla-bd">
      <table data-tabla="${nombre}">
        <caption>${nombre}</caption>
        <thead><tr>${t.columnas.map(([c, tipo]) => `<th class="${tipo || ""}">${c}</th>`).join("")}</tr></thead>
        <tbody>${t.filas.map((f) => `<tr>${f.map((v) => `<td>${escapar(v)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>`).join("");

  /** Devuelve las filas (tabla, índice) relacionadas con la fila seleccionada. */
  function relacionadas(tabla, idx) {
    const r = [[tabla, idx]];
    const fila = BD[tabla].filas[idx];
    const pedidos = BD.Pedidos.filas;
    const agregar = (t, pred) => BD[t].filas.forEach((f, i) => pred(f) && r.push([t, i]));

    if (tabla === "Pedidos") {
      agregar("Clientes", (c) => c[0] === fila[1]);
      agregar("Productos", (p) => p[0] === fila[2]);
    } else {
      const col = tabla === "Clientes" ? 1 : 2;
      const otra = tabla === "Clientes" ? "Productos" : "Clientes";
      const colOtra = tabla === "Clientes" ? 2 : 1;
      pedidos.forEach((p, i) => {
        if (p[col] === fila[0]) {
          r.push(["Pedidos", i]);
          agregar(otra, (o) => o[0] === p[colOtra]);
        }
      });
    }
    return r;
  }

  contTablas.addEventListener("click", (ev) => {
    const tr = ev.target.closest("tbody tr");
    if (!tr) return;
    const tabla = tr.closest("table").dataset.tabla;
    const idx = [...tr.parentNode.children].indexOf(tr);
    $$("tr.resaltado", contTablas).forEach((x) => x.classList.remove("resaltado"));
    relacionadas(tabla, idx).forEach(([t, i]) => {
      $(`table[data-tabla="${t}"] tbody`, contTablas).children[i].classList.add("resaltado");
    });
    if (tabla === "Clientes") {
      const [id, nombre] = BD.Clientes.filas[idx];
      $("#sql-ejemplo").innerHTML =
        `<span class="c">-- ¿Qué compró ${escapar(nombre)}?</span>\n` +
        `<span class="k">SELECT</span> p.fecha, pr.nombre, p.cantidad\n` +
        `<span class="k">FROM</span> Pedidos p\n<span class="k">JOIN</span> Productos pr <span class="k">ON</span> p.id_producto = pr.id\n` +
        `<span class="k">WHERE</span> p.id_cliente = <span class="s">${id}</span>;`;
    }
  });

  /* =====================================================================
     III. NO RELACIONAL
     ===================================================================== */
  const NOSQL = {
    documento: {
      titulo: "Bases documentales",
      ejemplos: "MongoDB, Couchbase, Firestore",
      texto: "Cada registro es un documento autocontenido (normalmente en formato JSON). Toda la información de un cliente —datos, pedidos y preferencias— vive junta, por lo que se lee de una sola vez. Dos documentos pueden tener campos diferentes sin modificar ninguna estructura.",
      codigo: `{
  "_id": "cliente_001",
  "nombre": "Lucía Moreno",
  "ciudad": "Valencia",
  "pedidos": [
    { "producto": "Cerámica artesanal", "cantidad": 2 },
    { "producto": "Jabón de laurel",    "cantidad": 5 }
  ],
  "preferencias": { "idioma": "es", "boletin": true }
}`,
    },
    clave: {
      titulo: "Bases clave–valor",
      ejemplos: "Redis, Amazon DynamoDB",
      texto: "Funcionan como un guardarropa: se entrega una ficha (la clave) y se recibe el abrigo (el valor). Son extremadamente rápidas y se usan para sesiones de usuario, carritos de compra y memoria temporal.",
      codigo: `"sesion:8f3a"   →  { "usuario": "cliente_001", "expira": "20:30" }
"carrito:001"   →  [ "cerámica", "aceite" ]
"visitas:hoy"   →  1847`,
    },
    grafo: {
      titulo: "Bases de grafos",
      ejemplos: "Neo4j, Amazon Neptune",
      texto: "Priorizan las conexiones. Los datos son nodos (personas, productos) unidos por relaciones con significado. Son ideales para redes sociales, detección de fraude y sistemas de recomendación.",
      codigo: `(Lucía)  -[COMPRÓ]->     (Cerámica)
(Sofía)  -[COMPRÓ]->     (Cerámica)
(Lucía)  -[ES_AMIGA_DE]-> (Sofía)
→ "Quienes compraron Cerámica también compraron Jabón de laurel"`,
    },
    columnar: {
      titulo: "Bases columnares",
      ejemplos: "Apache Cassandra, HBase, ClickHouse",
      texto: "Guardan los datos por columnas en lugar de por filas. Esto permite analizar millones de registros de una sola característica —por ejemplo, todas las temperaturas de un sensor— a gran velocidad.",
      codigo: `sensor_id  : [ S1,    S1,    S1,    S2    ... ]
hora       : [ 10:00, 10:01, 10:02, 10:00 ... ]
temperatura: [ 24.1,  24.3,  24.2,  19.8  ... ]`,
    },
  };

  const panelNosql = $("#panel-nosql");
  function mostrarNosql(tipo) {
    const d = NOSQL[tipo];
    panelNosql.style.animation = "none";
    void panelNosql.offsetWidth; // reinicia la animación
    panelNosql.style.animation = "";
    panelNosql.innerHTML = `
      <h3>${d.titulo}</h3>
      <p>${d.texto}</p>
      <p><strong>Ejemplos de tecnologías:</strong> ${d.ejemplos}</p>
      <pre>${escapar(d.codigo)}</pre>`;
    $$("#pestanas-nosql button").forEach((b) => b.classList.toggle("activa", b.dataset.tipo === tipo));
  }
  $("#pestanas-nosql").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) mostrarNosql(b.dataset.tipo);
  });
  mostrarNosql("documento");

  /* =====================================================================
     Motor vectorial de respaldo (réplica del servidor Java)
     Se usa solo si la página se abre sin el servidor.
     ===================================================================== */
  const Local = (() => {
    const DIM = ["Descanso", "Dinero", "Salud", "Tecnología", "Formación", "Trabajo remoto"];
    const RAICES = [
      ["vacacion", "descans", "dias libre", "dia libre", "permiso", "festiv", "asueto", "viaj", "playa", "familia", "libre"],
      ["gasto", "reembols", "dinero", "pago", "nomina", "sueldo", "factur", "viatico", "hotel", "avion", "comida", "cobr", "costo", "precio"],
      ["salud", "medic", "seguro", "enferm", "doctor", "hospital", "incapacidad", "consulta", "dolor", "receta", "bienestar"],
      ["comput", "laptop", "contrasen", "password", "sistema", "correo", "softwar", "internet", "red", "vpn", "equipo", "tecnolog", "clave"],
      ["curso", "capacit", "aprend", "formac", "certific", "taller", "estudi", "idioma", "diplomado", "beca"],
      ["casa", "remot", "home", "distancia", "hibrid", "teletrabaj", "oficina", "horario", "videollamada"],
    ];
    const DOCS = [
      ["D1", "Política de vacaciones", "Cada colaborador dispone de 12 días de vacaciones al cumplir su primer año, que aumentan conforme a la antigüedad. Las solicitudes de descanso se registran con 15 días de anticipación."],
      ["D2", "Reembolso de gastos de viaje", "Los gastos de viaje como hotel, avión y comida se reembolsan presentando factura dentro de los 10 días posteriores. El pago se deposita en la siguiente nómina."],
      ["D3", "Seguro de gastos médicos", "Todo el personal cuenta con seguro de gastos médicos mayores. Para una consulta o visita al hospital se presenta la credencial de la aseguradora."],
      ["D4", "Cambio de contraseña", "La contraseña del correo y del sistema se cambia cada 90 días desde el portal de tecnología. Si el equipo se bloquea, se solicita soporte por la mesa de ayuda."],
      ["D5", "Programa de capacitación", "La empresa ofrece cursos, talleres y certificaciones en línea. Las becas para idiomas y diplomados se solicitan al área de formación."],
      ["D6", "Lineamientos de trabajo remoto", "El esquema híbrido permite trabajar desde casa dos días por semana, respetando el horario laboral y conectándose a la VPN para videollamadas."],
      ["D7", "Incapacidades por enfermedad", "En caso de enfermedad, la incapacidad emitida por el doctor debe enviarse por correo a Recursos Humanos para justificar los días de ausencia."],
      ["D8", "Equipo de cómputo en casa", "Quien trabaja a distancia puede solicitar una laptop y accesorios. El equipo de tecnología configura la red y el software necesario."],
    ];
    const norm = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    function vectorizar(texto) {
      const t = " " + norm(texto).replace(/[^a-z0-9 ]/g, " ") + " ";
      const v = RAICES.map((rs) => rs.reduce((n, r) => n + (t.split(" " + r).length - 1), 0));
      const m = Math.hypot(...v);
      return m ? v.map((x) => x / m) : v;
    }
    function proyectar(v) {
      let x = 0, y = 0;
      const s = v.reduce((a, b) => a + b, 0);
      v.forEach((w, i) => {
        const ang = (Math.PI * 2 * i) / v.length - Math.PI / 2;
        x += w * Math.cos(ang); y += w * Math.sin(ang);
      });
      return s ? [x / s, y / s] : [0, 0];
    }
    const base = DOCS.map(([id, titulo, texto]) => ({ id, titulo, texto, vector: vectorizar(titulo + " " + texto) }));
    const coseno = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

    function search(q) {
      const qv = vectorizar(q);
      const resultados = base
        .map((d) => ({ ...d, xy: proyectar(d.vector), score: coseno(qv, d.vector) }))
        .sort((a, b) => b.score - a.score);
      return { dimensiones: DIM, consulta: { texto: q, vector: qv, xy: proyectar(qv) }, resultados };
    }

    function rag(q) {
      const r = search(q);
      const top = r.resultados.filter((d) => d.score > 0.2).slice(0, 2);
      const contexto = top.map((d) => `[${d.titulo}] ${d.texto}`).join("\n");
      const prompt = "Eres un asistente institucional. Responde SOLO con base en el contexto.\n\nCONTEXTO:\n" +
        (top.length ? contexto + "\n" : "(sin documentos relevantes)\n") + "\nPREGUNTA: " + q;
      let respuesta;
      if (!top.length) {
        respuesta = "No encontré información sobre ese tema en la base de conocimiento. En lugar de inventar una respuesta, le sugiero consultar con el área correspondiente.";
      } else {
        respuesta = `De acuerdo con el documento «${top[0].titulo}»: ${top[0].texto}`;
        if (top[1]) respuesta += ` Como información complementaria, puede revisar «${top[1].titulo}».`;
      }
      return { pregunta: q, vector: r.consulta.vector, recuperados: top.map(({ titulo, score }) => ({ titulo, score })), prompt, respuesta };
    }
    return { search, rag, DIM };
  })();

  /** Consulta la API Java; si no está disponible, usa el motor local. */
  async function api(ruta, q) {
    try {
      if (location.protocol === "file:") throw new Error("sin servidor");
      const res = await fetch(`/api/${ruta}?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error(res.status);
      return { datos: await res.json(), origen: "servidor" };
    } catch {
      return { datos: Local[ruta](q), origen: "local" };
    }
  }

  function estado(el, origen) {
    el.classList.toggle("local", origen === "local");
    el.textContent = origen === "servidor"
      ? "Resultado calculado por el servidor Java (API /api)."
      : "Resultado calculado en el navegador (inicie el servidor Java para usar la API).";
  }

  const chipsVector = (v, dims) =>
    `<div class="vector-chips">${v.map((x, i) => `<span>${dims[i]}: ${Number(x).toFixed(2)}</span>`).join("")}</div>`;

  /* =====================================================================
     IV. VECTORIAL — Mapa y buscador
     ===================================================================== */
  const svg = $("#mapa-vectorial");
  const C = 250, R = 190; // centro y radio del mapa
  const aPx = ([x, y]) => [C + x * R, C + y * R];

  function dibujarMapa(datos) {
    const dims = datos.dimensiones;
    let html = `<defs><radialGradient id="halo"><stop offset="0" stop-color="#8B5CF6" stop-opacity=".18"/><stop offset="1" stop-color="#8B5CF6" stop-opacity="0"/></radialGradient></defs>
      <circle cx="${C}" cy="${C}" r="${R}" fill="url(#halo)" stroke="rgba(34,211,238,.35)" stroke-dasharray="3 5"/>
      <circle cx="${C}" cy="${C}" r="${R * 0.5}" fill="none" stroke="rgba(255,255,255,.08)"/>`;
    dims.forEach((d, i) => {
      const ang = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
      const x = C + Math.cos(ang) * (R + 28), y = C + Math.sin(ang) * (R + 28);
      html += `<line x1="${C}" y1="${C}" x2="${C + Math.cos(ang) * R}" y2="${C + Math.sin(ang) * R}" stroke="rgba(255,255,255,.07)"/>`;
      html += `<text class="eje-concepto" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${d}</text>`;
    });

    const tieneConsulta = datos.consulta.vector.some((x) => x > 0);
    const top = new Set(datos.resultados.slice(0, 3).filter((r) => r.score > 0.2).map((r) => r.id));

    if (tieneConsulta) {
      const [qx, qy] = aPx(datos.consulta.xy);
      datos.resultados.filter((r) => top.has(r.id)).forEach((r) => {
        const [x, y] = aPx(r.xy);
        html += `<line class="linea" x1="${qx}" y1="${qy}" x2="${x}" y2="${y}"/>`;
      });
    }
    datos.resultados.forEach((r) => {
      const [x, y] = aPx(r.xy);
      html += `<g class="doc ${top.has(r.id) ? "top" : ""}"><title>${escapar(r.titulo)}</title>
        <circle cx="${x}" cy="${y}" r="9"/><text x="${x + 12}" y="${y + 4}">${r.id}</text></g>`;
    });
    if (tieneConsulta) {
      const [qx, qy] = aPx(datos.consulta.xy);
      html += `<g class="consulta"><circle cx="${qx}" cy="${qy}" r="11"/>
        <text x="${qx}" y="${qy - 18}" text-anchor="middle" font-weight="700" font-size="12" fill="#FBBF24">Su pregunta</text></g>`;
    }
    svg.innerHTML = html;
  }

  async function buscar(q) {
    const { datos, origen } = await api("search", q);
    dibujarMapa(datos);
    const hay = datos.consulta.vector.some((x) => x > 0);
    $("#vector-consulta").innerHTML = q
      ? `<p><strong>Vector de su pregunta:</strong></p>${chipsVector(datos.consulta.vector, datos.dimensiones)}`
      : "";
    const lista = $("#resultados-busqueda");
    if (!q) { lista.innerHTML = ""; }
    else if (!hay) {
      lista.innerHTML = `<li><h4>Sin coincidencias de significado</h4><p>Ningún concepto de la base se relaciona con su pregunta. Intente con temas como vacaciones, gastos, salud, tecnología, cursos o trabajo en casa.</p></li>`;
    } else {
      lista.innerHTML = datos.resultados.slice(0, 3).map((r, i) => {
        const pct = Math.round(r.score * 100);
        return `<li style="animation-delay:${i * 0.1}s"><span class="pct">${pct}%</span>
          <h4>${r.id} · ${escapar(r.titulo)}</h4><p>${escapar(r.texto)}</p>
          <div class="barra"><span style="width:${pct}%"></span></div></li>`;
      }).join("");
    }
    if (q) estado($("#estado-busqueda"), origen);
  }

  $("#form-busqueda").addEventListener("submit", (e) => {
    e.preventDefault();
    buscar($("#q-busqueda").value.trim());
  });
  $("#sugerencias-busqueda").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    $("#q-busqueda").value = b.textContent;
    buscar(b.textContent);
  });
  buscar(""); // dibuja el mapa inicial con los documentos

  /* =====================================================================
     VI. SIMULADOR RAG
     ===================================================================== */
  const pasos = $$("#pasos-rag li");
  const btnRag = $("#btn-rag");

  async function ejecutarRag(q) {
    if (!q) return;
    btnRag.disabled = true;
    pasos.forEach((p) => p.classList.remove("activo", "hecho"));
    const { datos, origen } = await api("rag", q);
    const det = (i) => $(".detalle", pasos[i]);

    const contenidos = [
      () => `«${escapar(datos.pregunta)}»`,
      () => `La pregunta se convierte en números:${chipsVector(datos.vector, Local.DIM)}`,
      () => datos.recuperados.length
        ? "Fragmentos recuperados:<br>" + datos.recuperados
            .map((r) => `• ${escapar(r.titulo)} — similitud ${Math.round(r.score * 100)}%`).join("<br>")
        : "No se encontró ningún documento suficientemente similar.",
      () => `Instrucción que recibe el modelo de lenguaje:<pre>${escapar(datos.prompt)}</pre>`,
      () => `<div class="respuesta-ia">${escapar(datos.respuesta)}</div>`,
    ];

    for (let i = 0; i < pasos.length; i++) {
      pasos[i].classList.add("activo");
      det(i).innerHTML = contenidos[i]();
      await esperar(1100);
      pasos[i].classList.replace("activo", "hecho");
    }
    estado($("#estado-rag"), origen);
    btnRag.disabled = false;
  }

  $("#form-rag").addEventListener("submit", (e) => {
    e.preventDefault();
    ejecutarRag($("#q-rag").value.trim());
  });
  $("#sugerencias-rag").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || btnRag.disabled) return;
    $("#q-rag").value = b.textContent;
    ejecutarRag(b.textContent);
  });
})();
