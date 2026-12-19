import * as k from "./caso.js";

const CASOS = { syn0025: "25 grupos", syn0050: "50 grupos" };
const REGLAS = {
  intensidad: "Cada grupo tiene todas sus horas", jornada: "Las clases respetan la jornada", reparto: "Las horas se reparten como se pide",
  disponibilidad: "Los docentes están disponibles", docente: "Ningún docente tiene dos clases a la vez", programa: "No hay cruces en un mismo semestre",
  salon: "Cada clase tiene un salón", capacidad: "Los grupos caben en su salón", recurso: "El salón es del tipo pedido", cambio: "Las horas seguidas no cambian de salón",
};
const $ = (id) => document.getElementById(id);
const crear = (etiqueta, props = {}, ...hijos) => {
  const e = Object.assign(document.createElement(etiqueta), props);
  e.append(...hijos);
  return e;
};
const texto = async (ruta) => {
  const r = await fetch(new URL(ruta, import.meta.url));
  if (!r.ok) throw new Error(`No se pudo leer ${ruta}`);
  return r.text();
};

let id = "syn0025", caso, clases = null, ocupacion = null, ver = "grupos", docente = 0, enCurso = null, carga = 0;

// ------------------------------------------------------------------------------ datos
async function cargar(nuevo) {
  const mia = ++carga;
  enCurso?.cancelar();
  const [h, s] = await Promise.all([texto(`./instancias/${nuevo}-horarios.dzn`), texto(`./instancias/${nuevo}-salones.dzn`)]);
  if (mia !== carga) return;
  id = nuevo;
  caso = k.leerCaso(h, s);
  docente = 0;
  invalidar(false);
  for (const b of $("casos").children) b.setAttribute("aria-pressed", b.dataset.id === id);
  pintarDatos();
}

/** Un dato cambió: lo que se había resuelto ya no corresponde. */
function invalidar(avisar = true, soloSalones = false) {
  enCurso?.cancelar();
  ocupacion = null;
  if (!soloSalones) clases = null;
  $("error").textContent = "";
  if (!soloSalones) $("r-horarios").textContent = avisar ? "Cambiaste los datos. Resuelve de nuevo." : "";
  $("r-salones").textContent = clases ? "Cambiaste los datos. Asigna los salones de nuevo." : "Primero asigna los horarios.";
  $("b-salones").disabled = !clases;
  pintarResultado();
}

function elegir(valor, opciones, etiqueta, alCambiar) {
  const s = crear("select", { ariaLabel: etiqueta }, ...opciones.map(([v, t]) => crear("option", { value: v, selected: String(v) === String(valor) }, t)));
  s.onchange = () => alCambiar(s.value);
  return s;
}
function numero(valor, min, max, etiqueta, alCambiar) {
  const e = crear("input", { type: "number", min, max, value: valor, ariaLabel: etiqueta });
  e.onchange = () => {
    const n = Math.min(max, Math.max(min, Math.round(Number(e.value)) || min));
    e.value = n;
    alCambiar(n);
  };
  return e;
}
const tabla = (titulos, filas) => crear("table", {}, crear("thead", {}, crear("tr", {}, ...titulos.map((t) => crear("th", { scope: "col" }, t)))),
  crear("tbody", {}, ...filas.map((f) => crear("tr", {}, ...f.map((c) => crear("td", {}, c))))));

function pintarDatos() {
  const tipos = caso.recursos.map((r) => [r, k.recurso(r)]);
  const docentes = caso.disponible.map((_, d) => [d, `Docente ${d + 1}`]);
  if (ver === "grupos") {
    $("datos").replaceChildren(tabla(["Grupo", "Programa", "Semestre", "Jornada", "Horas", "Docente", "Cupo", "Tipo de salón"], caso.grupos.map((g, i) => {
      const n = k.nombre(i), pon = (campo, salones = false) => (v) => { g[campo] = v; invalidar(true, salones); };
      return [n, g.programa, g.semestre,
        elegir(+g.nocturno, [[0, "Diurna"], [1, "Nocturna"]], `Jornada de ${n}`, (v) => pon("nocturno")(v === "1")),
        numero(g.horas, 2, 6, `Horas de ${n}`, pon("horas")),
        elegir(g.docente, docentes, `Docente de ${n}`, (v) => pon("docente")(Number(v))),
        numero(g.cupo, 1, 200, `Cupo de ${n}`, pon("cupo", true)),
        elegir(g.recurso, tipos, `Tipo de salón de ${n}`, pon("recurso", true))];
    })));
  } else if (ver === "salones") {
    $("datos").replaceChildren(tabla(["Salón", "Puestos", "Tipo"], caso.salones.map((s, i) => [`S${i + 1}`,
      numero(s.capacidad, 1, 300, `Puestos de S${i + 1}`, (v) => { s.capacidad = v; invalidar(true, true); }),
      elegir(s.recurso, tipos, `Tipo de S${i + 1}`, (v) => { s.recurso = v; invalidar(true, true); })])));
  } else {
    const cual = elegir(docente, docentes, "Docente", (v) => { docente = Number(v); pintarDatos(); $("datos").querySelector("select").focus(); });
    const filas = Array.from({ length: k.HORAS_DIA }, (_, f) => crear("tr", {}, crear("th", { scope: "row" }, k.reloj(f)), ...k.DIAS.map((_, d) => {
      const h = d * k.HORAS_DIA + f, b = crear("button", { ariaLabel: k.cuando(h) });
      const pintar = () => { b.setAttribute("aria-pressed", caso.disponible[docente][h]); b.textContent = caso.disponible[docente][h] ? "✓" : ""; };
      b.onclick = () => { caso.disponible[docente][h] = !caso.disponible[docente][h]; pintar(); invalidar(); };
      pintar();
      return crear("td", {}, b);
    })));
    $("datos").replaceChildren(crear("p", { style: "padding:0 12px" }, cual, " Marca las horas en que puede dictar clase."),
      crear("table", { className: "semana disp" }, cabeza(), crear("tbody", {}, ...filas)));
  }
  for (const b of $("pestanas").children) b.setAttribute("aria-pressed", b.dataset.ver === ver);
}
const cabeza = () => crear("thead", {}, crear("tr", {}, crear("th", { scope: "col" }, "Hora"), ...k.DIAS.map((d) => crear("th", { scope: "col" }, d))));

// ----------------------------------------------------------------------------- solver
let motor;
function minizinc() {
  motor ??= import("./minizinc/minizinc.mjs").then(async (m) => {
    const url = (f) => new URL(`./minizinc/${f}`, import.meta.url).href;
    await m.init({ workerURL: url("minizinc-worker.js"), wasmURL: url("minizinc.wasm"), dataURL: url("minizinc.data") });
    return m;
  });
  motor.catch(() => { motor = null; });
  return motor;
}

/** Corre los modelos juntos. `alMejorar` recibe la salida de cada solución. */
async function resolver(modelos, datos, estado, alMejorar) {
  const inicio = performance.now(), limite = Number($("limite").value), solver = $("solver").value;
  const segundos = () => Math.round((performance.now() - inicio) / 1000);
  let cancelado = false, solve = null, hubo = false, falla = "", agotado = false, mejor = "";
  const corrida = enCurso = { cancelar() { cancelado = true; solve?.cancel(); } };
  const pintar = () => { if (!cancelado) estado.textContent = `${hubo ? "Mejorando la solución" : "Buscando"}… ${segundos()} s${mejor}`; };
  const reloj = setInterval(() => {
    pintar();
    // El solver respeta su límite; este margen cubre la traducción del modelo.
    if (segundos() > limite + 30 && !agotado) { agotado = true; solve?.cancel(); }
  }, 500);
  ocupar(true);
  $("error").textContent = "";
  pintar();
  try {
    const [{ Model }, ...fuentes] = await Promise.all([minizinc(), ...modelos.map((x) => texto(`./modelos/${x}.mzn`))]);
    if (cancelado) return null;
    const m = new Model();
    for (const f of fuentes) m.addString(f);
    m.addDznString(datos);
    solve = m.solve({ jsonOutput: false, options: { solver, "time-limit": limite * 1000, "intermediate-solutions": true } });
    solve.on("solution", (e) => {
      if (cancelado) return;
      hubo = true;
      mejor = alMejorar(typeof e.output === "string" ? e.output : e.output.default);
      pintar();
    });
    solve.on("error", (e) => { falla ||= e.message ?? "error del modelo"; });
    let status = "UNKNOWN";
    try { status = (await solve).status; } catch (e) { if (!agotado && !cancelado) falla ||= e.message; }
    if (cancelado) return null;
    if (falla && !hubo) throw new Error(falla);
    return { hubo, status, tiempo: segundos() };
  } finally {
    clearInterval(reloj);
    if (enCurso === corrida) { enCurso = null; ocupar(false); }
  }
}

function ocupar(si) {
  $("b-horarios").disabled = si;
  $("b-salones").disabled = si || !clases;
  $("detener").hidden = !si;
}

const contar = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const penalizadas = () => {
  let seis = 0, mediodia = 0;
  clases.forEach((f, h) => f.forEach((x) => { if (x) { seis += k.franja(h) === 0; mediodia += k.franja(h) === 6 || k.franja(h) === 7; } }));
  return { seis, mediodia };
};
const libres = () => caso.salones.filter((_, s) => ocupacion.every((f) => f[s] < 0)).length;

function concluir(r, estado, resumen, sinSolucion) {
  if (!r) return;
  if (r.hubo) estado.textContent = `${r.status === "OPTIMAL_SOLUTION" ? "Solución óptima" : "La mejor solución encontrada, sin probar que sea óptima"}, en ${contar(r.tiempo, "segundo", "segundos")}. ${resumen()}`;
  else if (r.status === "UNSATISFIABLE") estado.textContent = sinSolucion;
  else estado.textContent = "No apareció una solución dentro del límite. Sube el límite o cambia de solver.";
}

async function etapa(estado, accion) {
  try { await accion(); } catch (e) {
    estado.textContent = "No se pudo resolver.";
    $("error").textContent = String(e.message || e).split("\n").slice(0, 4).join("\n");
  }
}

const asignarHorarios = () => etapa($("r-horarios"), async () => {
  invalidar(false);
  const aviso = k.imposibles(caso);
  if (aviso.length) { $("r-horarios").textContent = "No hay solución con estos datos."; $("error").textContent = aviso.slice(0, 5).join("\n"); return; }
  const decir = () => { const p = penalizadas(); return `${p.seis + p.mediodia} horas de clase en franjas que se quieren evitar.`; };
  const r = await resolver(["Horarios", "bloques"], k.datosHorarios(caso), $("r-horarios"), (salida) => {
    clases = k.leerClases(salida);
    pintarResultado();
    return `. ${decir()}`;
  });
  concluir(r, $("r-horarios"), decir, "No existe un horario que cumpla todas las reglas. Amplía la disponibilidad de algún docente o reparte sus grupos.");
  if (clases && r) $("r-salones").textContent = "Ya se pueden asignar los salones.";
});

const asignarSalones = () => etapa($("r-salones"), async () => {
  ocupacion = null;
  pintarResultado();
  const aviso = k.imposibles(caso);
  if (aviso.length) { $("r-salones").textContent = "No hay solución con estos datos."; $("error").textContent = aviso.slice(0, 5).join("\n"); return; }
  const decir = () => `${contar(libres(), "salón queda libre", "salones quedan libres")} toda la semana.`;
  const r = await resolver([$("modelo").value], k.datosSalones(caso, clases), $("r-salones"), (salida) => {
    ocupacion = k.leerOcupacion(salida);
    pintarResultado();
    return `. ${decir()}`;
  });
  concluir(r, $("r-salones"), decir, "No alcanzan los salones para este horario. Agrega puestos, cambia el tipo de un salón o calcula otro horario.");
  if (ocupacion && r) { $("vista").value = "salon"; pintarElementos(); }
});

// -------------------------------------------------------------------------- resultado
function pintarResultado() {
  $("resultado").hidden = !clases;
  if (!clases) return;
  const p = penalizadas();
  const cifras = [["Horas de clase", clases.flat().filter(Boolean).length], ["A las 6 a. m.", p.seis], ["Entre 12 m. y 2 p. m.", p.mediodia]];
  if (ocupacion) cifras.push(["Salones libres toda la semana", `${libres()} de ${caso.salones.length}`]);
  $("cifras").replaceChildren(...cifras.map(([t, v]) => crear("div", {}, crear("dt", {}, t), crear("dd", {}, String(v)))));
  const r = { ...k.revisarHorarios(caso, clases), ...(ocupacion && k.revisarSalones(caso, clases, ocupacion)) };
  $("revision").replaceChildren(...Object.entries(r).map(([regla, f]) => crear("li", { className: f.length ? "falla" : "ok" }, REGLAS[regla] + (f.length ? `. Incumplimientos: ${f.length}. ${f.slice(0, 3).join(", ")}` : ""))));
  $("vista").querySelector("[value=salon]").disabled = !ocupacion;
  if (!ocupacion && $("vista").value === "salon") $("vista").value = "programa";
  pintarElementos();
}

const VISTAS = {
  programa: { titulo: "Semestre", opciones: () => [...new Set(caso.grupos.map((g) => `${g.programa}-${g.semestre}`))].map((x) => [x, `Programa ${x.split("-")[0]}, semestre ${x.split("-")[1]}`]), incluye: (v, g) => `${g.programa}-${g.semestre}` === v },
  docente: { titulo: "Docente", opciones: () => [...new Set(caso.grupos.map((g) => g.docente))].sort((a, b) => a - b).map((d) => [d, `Docente ${d + 1}`]), incluye: (v, g) => g.docente === Number(v) },
  salon: { titulo: "Salón", opciones: () => caso.salones.map((s, i) => [i, `S${i + 1}, ${k.recurso(s.recurso)}, ${s.capacidad} puestos, ${contar(ocupacion.filter((f) => f[i] >= 0).length, "hora", "horas")}`]), incluye: (v, g, h, i) => ocupacion[h][v] === i },
};

function pintarElementos() {
  const vista = VISTAS[$("vista").value], antes = $("elemento").value, opciones = vista.opciones();
  $("n-elemento").textContent = vista.titulo;
  $("elemento").replaceChildren(...opciones.map(([v, t]) => crear("option", { value: v }, t)));
  if (opciones.some(([v]) => String(v) === antes)) $("elemento").value = antes;
  else if ($("vista").value === "salon") $("elemento").value = Math.max(0, caso.salones.findIndex((_, s) => ocupacion.some((f) => f[s] >= 0)));
  pintarSemana();
}

const salonDe = (h, i) => (ocupacion ? ocupacion[h].indexOf(i) : -1);

function pintarSemana() {
  const vista = VISTAS[$("vista").value], v = $("elemento").value;
  const en = (h) => caso.grupos.flatMap((g, i) => (clases[h][i] && vista.incluye(v, g, h, i) ? [i] : []));
  const igual = (a, b) => a.length && a.join() === b.join();
  const filas = Array.from({ length: k.HORAS_DIA }, () => []);
  k.DIAS.forEach((_, d) => {
    for (let f = 0; f < k.HORAS_DIA;) {
      const h = d * k.HORAS_DIA + f, g = en(h);
      let alto = 1;
      while (f + alto < k.HORAS_DIA && igual(g, en(h + alto))) alto++;
      const celda = crear("td", { rowSpan: alto });
      for (const i of g) {
        const s = salonDe(h, i);
        celda.className = "c" + (caso.grupos[i].nocturno ? " n" : "");
        celda.append(crear("b", {}, k.nombre(i)), `Docente ${caso.grupos[i].docente + 1}${s >= 0 ? `, S${s + 1}` : ""}`);
      }
      filas[f][d] = celda;
      f += alto;
    }
  });
  $("semana").replaceChildren(crear("table", { className: "semana" }, cabeza(), crear("tbody", {}, ...filas.map((c, f) => crear("tr", {}, crear("th", { scope: "row" }, k.reloj(f)), ...c.filter(Boolean))))));
}

function descargar() {
  const filas = [["grupo", "programa", "semestre", "docente", "dia", "hora", "salon"]];
  clases.forEach((fila, h) => fila.forEach((x, i) => {
    const g = caso.grupos[i], s = salonDe(h, i);
    if (x) filas.push([k.nombre(i), g.programa, g.semestre, g.docente + 1, k.DIAS[k.dia(h)], `${k.franja(h) + 6}:00`, s >= 0 ? `S${s + 1}` : ""]);
  }));
  const a = crear("a", { href: URL.createObjectURL(new Blob(["\ufeff" + filas.map((f) => f.join(",")).join("\n") + "\n"], { type: "text/csv" })), download: "horario.csv" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------------------- arranque
$("casos").append(...Object.entries(CASOS).map(([x, t]) => {
  const b = crear("button", { onclick: () => cargar(x) }, t);
  b.dataset.id = x;
  return b;
}));
for (const b of $("pestanas").children) b.onclick = () => { ver = b.dataset.ver; pintarDatos(); };
$("restaurar").onclick = () => cargar(id);
$("b-horarios").onclick = asignarHorarios;
$("b-salones").onclick = asignarSalones;
$("detener").onclick = () => {
  const estado = clases && $("r-salones").textContent.includes("…") ? $("r-salones") : $("r-horarios");
  enCurso?.cancelar();
  estado.textContent = "Detenido. " + (estado === $("r-horarios") ? (clases ? "Quedó la última solución encontrada." : "") : (ocupacion ? "Quedó la última solución encontrada." : ""));
  if (clases && !ocupacion) $("r-salones").textContent = estado === $("r-salones") ? "Detenido." : "Ya se pueden asignar los salones.";
};
$("vista").onchange = pintarElementos;
$("elemento").onchange = pintarSemana;
$("descargar").onclick = descargar;
cargar(id).catch((e) => { $("error").textContent = e.message; });
