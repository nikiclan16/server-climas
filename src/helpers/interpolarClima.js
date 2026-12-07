// OpenWeather entrega el pronóstico cada 3 horas (periodos 3, 6, ... 24). Los demás periodos se calculan por interpolación
// lineal entre el dato anterior y el siguiente.
export const HORAS_CON_DATO = [3, 6, 9, 12, 15, 18, 21, 24];
export const HORAS_INTERMEDIAS = Array.from({ length: 24 }, (_, i) => i + 1).filter((n) => n % 3 !== 0);

const numero = (v) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

/**
 * Valor interpolado de una variable ("t", "h" o "v") en el periodo intermedio n. Para los periodos 1 y 2 el dato anterior es
 * el periodo 24 del día previo (si no existe, se usa el 3). Devuelve null si no hay con qué calcularlo.
 */
export const interpolar = (fila, anterior, n, variable) => {
  const desde = n - (n % 3);
  const b = numero(fila[`p${desde + 3}_${variable}`]);
  const a = desde === 0 ? numero(anterior?.[`p24_${variable}`]) ?? b : numero(fila[`p${desde}_${variable}`]);
  if (a === null || b === null) return null;
  return Number((a + ((b - a) * (n - desde)) / 3).toFixed(4));
};
