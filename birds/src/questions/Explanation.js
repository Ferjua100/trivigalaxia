// Construye los datos de la representación visual de una multiplicación:
// "a × b" = a grupos de b objetos. ExplanationOverlay los dibuja y anima.

const ENCOURAGE = [
  '¡No pasa nada! Equivocarse es parte de aprender.',
  '¡Casi! Ahora ya sabes el truco.',
  '¡Muy bien por intentarlo! Vamos a contarlo juntos.',
  '¡Ánimo! Los grandes campeones también fallan.',
  '¡Tú puedes! La próxima vez te saldrá genial.',
];

/**
 * @param {number} a número de grupos
 * @param {number} b objetos por grupo
 * @param {object} [o] {maxWidth, maxHeight, chosen}
 * @returns {{a,b,total,groups:Array<{index,count,from,to}>, layout:{cols,rows,iconSize,gap,groupGap,groupsPerRow}, title, sentence, hint, message, icon}}
 */
export function buildExplanation(a, b, o = {}) {
  const total = a * b;
  const maxW = o.maxWidth || 1100;
  const maxH = o.maxHeight || 380;

  // Grupos: cada grupo es una fila (o celda) con b iconos
  const groups = [];
  for (let i = 0; i < a; i++) groups.push({ index: i, count: b, from: i * b + 1, to: (i + 1) * b });

  // Distribución: un grupo por fila si caben; si hay muchos grupos, varias columnas de grupos.
  const groupsPerRow = a <= 6 ? 1 : a <= 12 ? 2 : 3;
  const rows = Math.ceil(a / groupsPerRow);
  const labelW = 80; // espacio para el subtotal de cada grupo
  const groupGap = 40;
  let iconSize = Math.min(54, (maxH - rows * 26) / rows, (maxW - groupsPerRow * labelW - (groupsPerRow - 1) * groupGap) / (groupsPerRow * Math.max(1, b) * 1.15));
  iconSize = Math.max(14, Math.floor(iconSize));
  const gap = Math.max(2, Math.round(iconSize * 0.15));

  // Icono: monedas para números pequeños, estrellas para variar
  const icon = (a + b) % 2 === 0 ? 'icon_coin' : 'icon_star';

  return {
    a,
    b,
    total,
    groups,
    icon,
    layout: { cols: b, rows, iconSize, gap, groupGap, groupsPerRow, labelW },
    title: `${a} × ${b}`,
    sentence: a === 1 ? `${a} grupo de ${b}` : `${a} grupos de ${b}`,
    hint: hintFor(a, b),
    message: ENCOURAGE[Math.floor(Math.random() * ENCOURAGE.length)],
    chosen: o.chosen ?? null,
  };
}

/** Trucos sencillos para memorizar algunas tablas */
function hintFor(a, b) {
  const t = Math.min(a, b);
  const other = Math.max(a, b);
  if (t === 0) return 'Cualquier número por 0 es 0.';
  if (t === 1) return `Multiplicar por 1 deja el número igual: ${other}.`;
  if (t === 2) {
    // coherente con el dibujo (a grupos de b): si el dibujo es "n grupos de 2" se explica el cambio de orden
    if (b === 2 && a > 2) return `${a} grupos de 2 es lo mismo que 2 grupos de ${a}: el doble de ${a}, ${a} + ${a}.`;
    return `Multiplicar por 2 es sumar el número dos veces: ${other} + ${other}.`;
  }
  if (a === 10 || b === 10) return 'Para multiplicar por 10, pon un 0 al final.';
  // ×11 con un número de una cifra: se repite la cifra (11 × 9 = 99)
  if ((a === 11 && b <= 9) || (b === 11 && a <= 9)) return `Para ×11 con un número de una cifra, se repite la cifra: ${a} × ${b} = ${a * b}.`;
  if (a === 5 || b === 5) return 'La tabla del 5 siempre termina en 0 o en 5.';
  // el truco del 9 solo vale hasta 9 × 10 (9 × 11 = 99 suma 18)
  if ((a === 9 && b <= 10) || (b === 9 && a <= 10)) return 'En la tabla del 9 (hasta 9 × 10), las cifras del resultado suman 9.';
  if (a === 4 || b === 4) return 'Multiplicar por 4 es hacer el doble del doble.';
  return 'Si cambias el orden, el resultado es el mismo: ' + `${a} × ${b} = ${b} × ${a}.`;
}

export default buildExplanation;
