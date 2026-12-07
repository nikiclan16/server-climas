// Corrige datos_clima donde quedó la humedad igual a la temperatura. Solo toca esas celdas:
//  - periodos intermedios: temperatura, humedad y viento interpolados entre los datos de cada 3 horas (son ESTIMACIONES);
//  - periodos 3, 6, ... 24 (días duplicados): la humedad de la última fecha correcta en ese mismo periodo.
// Uso: PGHOST=... PGPORT=... PGUSER=... PGPASSWORD=... PGDATABASE=... node scripts/corregir_horas_intermedias.js [--aplicar]
// Sin --aplicar solo cuenta. Con --aplicar guarda antes una copia en datos_clima_respaldo_<fecha>.
import pg from "pg";
import { HORAS_CON_DATO, HORAS_INTERMEDIAS, interpolar } from "../src/helpers/interpolarClima.js";

const aplicar = process.argv.includes("--aplicar");
const db = new pg.Client();
await db.connect();

const danada = (f, n) => f[`p${n}_t`] !== null && Number(f[`p${n}_t`]) === Number(f[`p${n}_h`]);
const { rows } = await db.query("SELECT ctid::text AS fila_id, * FROM datos_clima ORDER BY ucp, fecha");

const cambios = [];
let ucp = null;
let anterior = null;
let humedad = {};
let celdas = 0;
let sinDato = 0;
for (const original of rows) {
  if (original.ucp !== ucp) [ucp, anterior, humedad] = [original.ucp, null, {}];
  const f = { ...original };
  const nuevos = {};
  for (const n of HORAS_CON_DATO) {
    if (!danada(original, n)) {
      if (original[`p${n}_h`] !== null) humedad[n] = original[`p${n}_h`];
    } else if (humedad[n] !== undefined) {
      nuevos[`p${n}_h`] = f[`p${n}_h`] = humedad[n];
      celdas++;
    } else sinDato++;
  }
  for (const n of HORAS_INTERMEDIAS) {
    if (!danada(original, n)) continue;
    const v = Object.fromEntries(["t", "h", "v"].map((x) => [x, interpolar(f, anterior, n, x)]));
    if (v.t === null || v.h === null || v.t === v.h) {
      sinDato++;
      continue;
    }
    for (const x of ["t", "h", "v"]) if (v[x] !== null) nuevos[`p${n}_${x}`] = f[`p${n}_${x}`] = v[x];
    celdas++;
  }
  anterior = f;
  if (Object.keys(nuevos).length) cambios.push([original.fila_id, nuevos]);
}
console.log(`${rows.length} filas revisadas, ${cambios.length} por corregir (${celdas} periodos; ${sinDato} sin datos para calcular).`);

if (aplicar && cambios.length) {
  const respaldo = `datos_clima_respaldo_${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`;
  await db.query("BEGIN");
  await db.query(`CREATE TABLE ${respaldo} AS SELECT * FROM datos_clima`);
  // El ctid cambia al actualizar una fila, pero cada fila se actualiza una sola vez.
  for (const [id, nuevos] of cambios) {
    const columnas = Object.keys(nuevos);
    const asignaciones = columnas.map((c, i) => `${c}=$${i + 2}`).join(", ");
    await db.query(`UPDATE datos_clima SET ${asignaciones} WHERE ctid=$1::tid`, [id, ...Object.values(nuevos)]);
  }
  await db.query("COMMIT");
  console.log(`Corregido. Copia previa en ${respaldo}.`);
}
await db.end();
