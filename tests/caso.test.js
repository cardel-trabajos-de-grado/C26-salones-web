import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as k from "../sitio/caso.js";

const leer = (n) => readFileSync(new URL(`../sitio/instancias/${n}`, import.meta.url), "utf8");
const casos = { syn0025: [25, 10, 12], syn0050: [50] };
const total = (r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v.length).map(([x, v]) => [x, v.length]));

for (const [id, [grupos]] of Object.entries(casos)) test(`${id} se lee y se reescribe igual`, () => {
  const h = leer(`${id}-horarios.dzn`), s = leer(`${id}-salones.dzn`), c = k.leerCaso(h, s);
  assert.equal(c.grupos.length, grupos);
  const vacias = Array.from({ length: k.HORAS }, () => c.grupos.map(() => false));
  const h2 = k.datosHorarios(c), s2 = k.datosSalones(c, vacias);
  assert.deepEqual(k.leerCaso(h2, s2), c);
  assert.deepEqual(k.matriz(h2, "D"), k.matriz(h, "D"));
  const plano = (t, n) => t.match(new RegExp(`(?:^|\\n)${n}\\s*=([^;]*);`))[1].replace(/\s/g, "");
  for (const n of ["diurno", "nocturno", "Da", "Ad", "H", "docentes", "asignaturas"]) assert.equal(plano(h2, n), plano(h, n), n);
  for (const n of ["Recursos", "sede", "salones", "Sc", "Sr", "N", "Ar", "Ae"]) assert.equal(plano(s2, n), plano(s, n), n);
  assert.deepEqual(k.imposibles(c), []);
});

const caso = () => ({
  recursos: ["Aula", "Sala"], sede: 1,
  grupos: [
    { programa: 1, semestre: 1, codigo: 1, grupo: 1, nocturno: false, horas: 2, docente: 0, cupo: 20, recurso: "Aula" },
    { programa: 1, semestre: 1, codigo: 2, grupo: 1, nocturno: false, horas: 4, docente: 1, cupo: 20, recurso: "Sala" },
  ],
  salones: [{ capacidad: 30, recurso: "Aula" }, { capacidad: 30, recurso: "Sala" }],
  disponible: [Array(96).fill(true), Array(96).fill(true)],
});
const poner = (...horas) => Array.from({ length: 96 }, (_, h) => horas.map((x) => x.includes(h)));

test("una solución correcta no tiene incumplimientos", () => {
  const C = poner([2, 3], [4, 5, 20, 21]);
  assert.deepEqual(total(k.revisarHorarios(caso(), C)), {});
  const S = C.map(([a, b]) => [a ? 0 : -1, b ? 1 : -1]);
  assert.deepEqual(total(k.revisarSalones(caso(), C, S)), {});
});
test("cada regla se detecta", () => {
  const r = (...h) => Object.keys(total(k.revisarHorarios(caso(), poner(...h))));
  assert.deepEqual(r([2, 3], [4, 5]), ["intensidad"]);
  assert.deepEqual(r([12, 13], [4, 5, 20, 21]), ["jornada"]);
  assert.deepEqual(r([2, 4], [5, 6, 20, 21]), ["reparto"]);
  assert.deepEqual(r([2, 3], [4, 5, 6, 20]), ["reparto"]);
  assert.deepEqual(r([2, 3], [3, 4, 20, 21]), ["programa"]);
  const c = caso(); c.disponible[0][2] = false; c.grupos[1].docente = 0; c.grupos[1].programa = 2;
  assert.deepEqual(total(k.revisarHorarios(c, poner([2, 3], [3, 4, 20, 21]))), { disponibilidad: 1, docente: 1 });
  const C = poner([2, 3], [4, 5, 20, 21]);
  const S = C.map(([a, b]) => [b ? 1 : -1, a ? 0 : -1]);
  assert.deepEqual(total(k.revisarSalones(caso(), C, S)), { recurso: 6 });
  S[3] = [-1, -1];
  assert.deepEqual(total(k.revisarSalones(caso(), C, S)), { salon: 1, recurso: 5, cambio: 1 });
});
test("avisa lo que no puede tener solución", () => {
  const c = caso(); c.grupos[0].cupo = 40; c.disponible[1].fill(false);
  assert.equal(k.imposibles(c).length, 2);
});
test("las horas se escriben bien", () => {
  assert.deepEqual([0, 5, 6, 7, 15].map(k.reloj), ["6:00 a. m.", "11:00 a. m.", "12:00 m.", "1:00 p. m.", "9:00 p. m."]);
});
