// TriviGalaxia — las cuentas de «pagar con monedas» (js/ui/pay.js): de qué tamaño salen las piezas para que el monedero y la bandeja quepan a la vez
// y con las monedas lo más grandes posible. Funciones puras, sin página: las prueba tests/unit/hacer-pantallas.test.js.
//
// Todo se mide con `unit`: los píxeles de la moneda de 2 €. Las demás salen de ella (coins.js).

import { pieceSize, smallest } from './coins.js';

export const TOUCH = 44;
const BIGGEST = 124, ON_BOARD = 240;      // en la pizarra, sin bandeja, se ven desde el fondo de la clase

/** Alto de unas cajas puestas en filas de ancho `width`. @param {Array<{ w: number, h: number }>} boxes */
export function flowHeight(boxes, width, gap) {
  let x = 0, row = 0, total = 0;
  for (const box of boxes) {
    if (x && x + gap + box.w > width + 0.5) { total += row + gap; x = 0; row = 0; }
    x += (x ? gap : 0) + box.w; row = Math.max(row, box.h);
  }
  return total + row;
}
/** Un montón del monedero: la pieza y un poco más por las que asoman detrás. */
export const pileBox = (value, unit) => { const { w, h } = pieceSize(value, unit); return { w: Math.max(TOUCH, w) + 5, h: Math.max(TOUCH, h) + 6 }; };
/** Un grupo de la bandeja: `n` piezas iguales en abanico, cada una `lean` píxeles más allá. */
export const groupBox = (value, n, unit, lean, touch = TOUCH) => { const { w, h } = pieceSize(value, unit); return { w: Math.max(touch, w + (n - 1) * lean), h: Math.max(touch, h) }; };
/** Con menos, alguna pieza bajaría de 44 píxeles (o de `touch`). */
export const leastUnit = (values, touch = TOUCH) => touch / smallest(values);

/**
 * Tamaño de las piezas: el mayor con el que caben el monedero entero y una bandeja en la que se pueda pagar.
 * @param {number[]} values clases del monedero @param {{ width: number, height: number, gap: number }} space `height`: para las dos cosas
 * @returns {{ unit: number, purse: number }} `purse`: alto del monedero
 */
export function fitPurse(values, { width, height, gap }, { tray = true } = {}) {
  const least = leastUnit(values), high = (unit) => flowHeight(values.map((value) => pileBox(value, unit)), width, gap);
  const needs = (unit) => (tray ? Math.max(flowHeight(values.slice(0, 5).map((value) => groupBox(value, 2, unit, unit * 0.2)), width, gap), pieceSize(values[0], unit).h * 1.25) : 0);
  let unit = Math.max(least, Math.min(tray ? BIGGEST : ON_BOARD, width / 3.2));
  while (unit > least && high(unit) + needs(unit) > height) unit = Math.max(least, unit - 1);
  return { unit, purse: high(unit) };
}

/**
 * Lo mismo para lo que hay en la bandeja: primero se juntan las piezas y, si no basta, encogen. Solo cuando no hay otra (muchas piezas, móvil pequeño y
 * letra grande) bajan de 44 píxeles, y se avisa con `tight`; las del monedero, nunca. @param {Array<[number, number]>} groups [valor, cuántas]
 */
export function fitTray(groups, { width, height, gap, unit, apart = false }) {      // `apart`: si hay sitio, sin montarse unas en otras
  if (!groups.length || !groups.every(([value]) => pieceSize(value, 1).w > 0)) return { unit, lean: 0, touch: TOUCH };      // lo que no es una moneda no mide nada: sin esto, no acabaría nunca
  for (const touch of [TOUCH, 38, 33]) {
    const least = Math.min(unit, leastUnit(groups.map(([value]) => value), touch));
    for (let size = unit; ; size = Math.max(least, size - 1)) {
      for (const part of [...(apart ? [1.02, 0.7] : []), 0.42, 0.32, 0.24, 0.17, 0.11]) {
        const boxes = groups.map(([value, n]) => groupBox(value, n, size, size * part, touch));
        if (boxes.every((box) => box.w <= width) && flowHeight(boxes, width, gap) <= height) return { unit: size, lean: size * part, touch, tight: touch < TOUCH };      // un grupo no se parte en dos filas
      }
      if (size <= least) break;
    }
  }
  const last = leastUnit(groups.map(([value]) => value), 33), most = Math.min(...groups.map(([value, n]) => (width - pieceSize(value, last).w) / Math.max(1, n - 1)));
  return { unit: last, lean: Math.max(1, Math.min(last * 0.11, most)), touch: 33, tight: true };
}
