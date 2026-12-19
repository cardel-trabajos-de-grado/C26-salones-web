# Asignación de horarios y salones, versión web

Página que arma el horario semanal de una sede universitaria y reparte los salones con programación por restricciones.

**En línea:** https://cardel-trabajos-de-grado.github.io/C26-salones-web/

| | |
|---|---|
| Autor del trabajo de grado | Jhojan Alexander Velasquez Erazo |
| Director | Carlos Andrés Delgado Saavedra |
| Universidad y programa | Universidad del Valle, sede Tuluá. Ingeniería de Sistemas |
| Año | 2022 |
| Código original | [Interfaz](https://github.com/cardel-trabajos-de-grado/C26-Asignacion-de-Salones) y [servidor](https://github.com/cardel-trabajos-de-grado/C26-BackEndAsignacionSalones) |
| Modelos y datos | [classroom-assignment-replication](https://github.com/papers-data/classroom-assignment-replication), versión 1.0.5, [10.5281/zenodo.21852370](https://doi.org/10.5281/zenodo.21852370) |

El trabajo de grado entregó una aplicación web con los modelos en un servidor. Esta versión ejecuta [MiniZinc](https://www.minizinc.org) en el navegador, sin servidor y sin cuentas.

## Qué trae

- Dos casos sintéticos, de 25 y 50 grupos. No tienen docentes ni cursos reales.
- Edición de grupos, salones y disponibilidad docente.
- La etapa de horarios y las tres formulaciones de la etapa de salones.
- Tres solvers: Chuffed, HiGHS y COIN-BC.
- El horario por programa y semestre, por docente o por salón, y su descarga en CSV.
- Una comprobación de cada regla sobre la solución, escrita aparte del solver.

## Modelos

`sitio/modelos/` tiene los cuatro modelos del paquete sin cambios. La página agrega `bloques.mzn` a la etapa de horarios. Esa regla exige que las horas de un grupo en un mismo día vayan seguidas. `Horarios.mzn` por sí solo acepta cuatro horas con una libre en medio, y no revisa la primera hora del lunes.

| Caso | Óptimo con `Horarios.mzn` | Óptimo con `bloques.mzn` |
|---|---|---|
| 25 grupos | 10 | 10 |
| 50 grupos | 9 | 10 |

El óptimo cuenta las horas de clase a las 6 a. m. y entre las 12 m. y las 2 p. m.

## Tiempos

En un computador de escritorio con Chuffed, los horarios tardan unos 6 segundos con 25 grupos y unos 26 con 50. Los salones tardan entre 5 y 10 segundos. La primera vez se descargan unos 6 MB.

## Cómo ejecutarla

Requiere Node 22 y Python 3.

```bash
./armar.sh
python3 -m http.server -d sitio 8000
```

Pruebas: `node --test tests/caso.test.js`

## Licencias

Los modelos del paquete tienen licencia MIT y las instancias, CC BY 4.0. El texto está en `sitio/modelos/LICENSE`. MiniZinc para JavaScript se distribuye con licencia MPL 2.0, y `armar.sh` lo copia desde npm al armar la página.
