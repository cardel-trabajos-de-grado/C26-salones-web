// Un caso: grupos, docentes y salones. Se lee de los .dzn del artículo y se vuelve a escribir en ese formato.
export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const HORAS_DIA = 16;
export const HORAS = DIAS.length * HORAS_DIA;
export const HORAS_DIURNAS = 12;

export const dia = (h) => Math.floor(h / HORAS_DIA);
export const franja = (h) => h % HORAS_DIA;
export const esNocturna = (h) => franja(h) >= HORAS_DIURNAS;
export const reloj = (f) => `${(f + 5) % 12 + 1}:00 ${f < 6 ? "a. m." : f === 6 ? "m." : "p. m."}`;
export const cuando = (h) => `${DIAS[dia(h)]} ${reloj(franja(h))}`;

const RECURSOS = { Ninguno: "Aula", SalaSistemas: "Sala de sistemas", LabAlimentos: "Lab. de alimentos", LabElectronica: "Lab. de electrónica" };
export const recurso = (r) => RECURSOS[r] ?? r;

const campo = (texto, nombre) => {
  const m = texto.match(new RegExp(`(?:^|\\n)\\s*${nombre}\\s*=\\s*([^;]*);`));
  if (!m) throw new Error(`Falta ${nombre} en los datos`);
  return m[1];
};
const lista = (texto, nombre) => campo(texto, nombre).replace(/[[\]\s]/g, "").split(",").filter(Boolean);

/** Lee una matriz de MiniZinc, [| a, b | c, d |], como filas de textos. */
export function matriz(texto, nombre) {
  return campo(texto, nombre).replace(/\[\||\|\]/g, "").split("|")
    .map((f) => f.split(",").map((x) => x.trim()).filter(Boolean)).filter((f) => f.length);
}

export function leerCaso(horarios, salones) {
  const docentes = lista(horarios, "Ad").map(Number), cupos = lista(salones, "Ae").map(Number), pide = lista(salones, "Ar");
  const D = matriz(horarios, "D"), capacidades = lista(salones, "Sc").map(Number), tiene = lista(salones, "Sr");
  return {
    recursos: lista(salones, "Recursos"),
    sede: Number(campo(salones, "sede")),
    grupos: matriz(horarios, "A").map(([programa, semestre, codigo, grupo, nocturno, horas], i) => ({
      programa: +programa, semestre: +semestre, codigo: +codigo, grupo: +grupo, nocturno: nocturno === "1", horas: +horas,
      docente: docentes[i] - 1, cupo: cupos[i], recurso: pide[i],
    })),
    salones: capacidades.map((capacidad, i) => ({ capacidad, recurso: tiene[i] })),
    // disponible[docente][hora]
    disponible: D[0].map((_, d) => D.map((f) => f[d] === "true")),
  };
}

const escribirMatriz = (filas) => `[|${filas.map((f) => f.join(", ")).join("\n|")}|]`;

export function datosHorarios(c) {
  const horas = [...Array(HORAS).keys()];
  return [
    `diurno = {${horas.filter((h) => !esNocturna(h)).map((h) => h + 1)}};`,
    `nocturno = {${horas.filter(esNocturna).map((h) => h + 1)}};`,
    `H = ${HORAS};`, `asignaturas = ${c.grupos.length};`, `docentes = ${c.disponible.length};`,
    `A = ${escribirMatriz(c.grupos.map((g) => [g.programa, g.semestre, g.codigo, g.grupo, +g.nocturno, g.horas]))};`,
    `Da = [${c.disponible.map((_, d) => `{${c.grupos.flatMap((g, i) => (g.docente === d ? [i + 1] : []))}}`)}];`,
    `Ad = [${c.grupos.map((g) => g.docente + 1)}];`,
    `D = ${escribirMatriz(horas.map((h) => c.disponible.map((d) => d[h])))};`,
  ].join("\n");
}

/** `clases[h][g]` dice si el grupo g tiene clase en la hora h. */
export function datosSalones(c, clases) {
  const n = c.grupos.length;
  return [
    `Recursos = [${c.recursos}];`, `sede = ${c.sede};`, `salones = ${c.salones.length};`,
    `Sc = [${c.salones.map((s) => s.capacidad)}];`, `Sr = [${c.salones.map((s) => s.recurso)}];`,
    `N = ${HORAS};`, "ini = 1;", `fin = ${n};`, `Asig = ${n};`,
    `Ar = [${c.grupos.map((g) => g.recurso)}];`, `Ae = [${c.grupos.map((g) => g.cupo)}];`,
    `C = ${escribirMatriz(clases)};`,
    `SAI = ${escribirMatriz(clases.map(() => c.salones.map(() => 0)))};`,
  ].join("\n");
}

export const leerClases = (salida) => matriz(salida, "C").map((f) => f.map((x) => x === "true"));
/** Salida de la segunda etapa: `ocupacion[h][s]` es el grupo, o -1 si el salón está libre. */
export const leerOcupacion = (salida) => matriz(salida, "SAI").map((f) => f.map((x) => Number(x) - 1));

// ------------------------------------------------------------- revisión sin el solver

const horasDe = (clases, g) => clases.flatMap((f, h) => (f[g] ? [h] : []));

/** Revisa cada restricción de la primera etapa. Devuelve, por regla, los incumplimientos. */
export function revisarHorarios(c, clases) {
  const r = { intensidad: [], jornada: [], reparto: [], disponibilidad: [], docente: [], programa: [] };
  c.grupos.forEach((g, i) => {
    const horas = horasDe(clases, i);
    if (horas.length !== g.horas) r.intensidad.push(`${nombre(i)}: ${horas.length} de ${g.horas} horas`);
    for (const h of horas) {
      if (esNocturna(h) !== g.nocturno) r.jornada.push(`${nombre(i)}: ${cuando(h)}`);
      if (!c.disponible[g.docente][h]) r.disponibilidad.push(`${nombre(i)}: ${cuando(h)}`);
    }
    DIAS.forEach((d, k) => {
      const f = horas.filter((h) => dia(h) === k).map(franja);
      if (!f.length) return;
      const cabe = g.horas <= 3 ? f.length === g.horas : g.horas === 4 ? f.length === 2 || f.length === 4 : f.length === 2 || f.length === 3;
      if (!cabe || f.at(-1) - f[0] !== f.length - 1) r.reparto.push(`${nombre(i)}: ${d}`);
    });
  });
  clases.forEach((fila, h) => {
    const a = fila.flatMap((x, i) => (x ? [i] : []));
    a.forEach((x, k) => a.slice(k + 1).forEach((y) => {
      const p = c.grupos[x], q = c.grupos[y];
      const donde = `${nombre(x)} y ${nombre(y)}: ${cuando(h)}`;
      if (p.docente === q.docente) r.docente.push(donde);
      if (p.programa === q.programa && p.semestre === q.semestre && p.codigo !== q.codigo) r.programa.push(donde);
    }));
  });
  return r;
}

export function revisarSalones(c, clases, ocupacion) {
  const r = { salon: [], capacidad: [], recurso: [], cambio: [] };
  const donde = (h, g) => ocupacion[h].flatMap((x, s) => (x === g ? [s] : []));
  c.grupos.forEach((g, i) => {
    for (let h = 0; h < HORAS; h++) {
      const s = donde(h, i);
      if (s.length !== +clases[h][i]) r.salon.push(`${nombre(i)}: ${cuando(h)}`);
      for (const x of s) {
        if (c.salones[x].capacidad < g.cupo) r.capacidad.push(`${nombre(i)} en S${x + 1}`);
        if (c.salones[x].recurso !== g.recurso) r.recurso.push(`${nombre(i)} en S${x + 1}`);
      }
      if (franja(h) && clases[h][i] && clases[h - 1][i] && donde(h - 1, i)[0] !== s[0]) r.cambio.push(`${nombre(i)}: ${cuando(h)}`);
    }
  });
  return r;
}

export const nombre = (i) => `G${i + 1}`;

/** Causas de que no haya solución que se ven sin resolver. */
export function imposibles(c) {
  const avisos = [];
  c.grupos.forEach((g, i) => {
    if (!c.salones.some((s) => s.recurso === g.recurso && s.capacidad >= g.cupo)) avisos.push(`${nombre(i)} necesita ${g.cupo} puestos en un salón de este tipo: ${recurso(g.recurso)}. No hay ninguno.`);
    if (c.disponible[g.docente].filter((x, h) => x && esNocturna(h) === g.nocturno).length < g.horas) avisos.push(`${nombre(i)} necesita ${g.horas} horas ${g.nocturno ? "nocturnas" : "diurnas"}, y su docente ofrece menos.`);
  });
  return avisos;
}
