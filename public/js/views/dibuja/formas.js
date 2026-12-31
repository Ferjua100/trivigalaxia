// Clásicos · DIBUJA Y ADIVINA: la línea recta y el círculo (docs/DIBUJA.md). Con ratón no salen a pulso, y una casa que no cierra no se puede rellenar con el cubo.
//
//   shapePoints('recta' | 'redondel', x0, y0, x, y) → [x, y, x, y…]      de donde se ha pulsado a donde se ha soltado, en medidas de la lámina
//
// En el registro y en la red no son nada especial: un trazo como los demás, escrito de una vez al soltar. Una recta son 13 letras; un sol, unas 60.

/** Si casi está tumbada, o casi de pie, lo está del todo. Lo que se puede desviar, en tantos por uno: unos 4 grados. */
const LEVEL = 0.07;
/** Los puntos del círculo: al menos FEW; en los grandes, bastantes para que no se note por dónde empieza (ROUND), y a menos de 31, que si no cuestan cinco letras en vez de dos. */
const FEW = 8, ROUND = 3.2, STEP = 30;

export function shapePoints(kind, x0, y0, x, y) {
  const dx = x - x0, dy = y - y0;
  if (kind === 'recta') return [x0, y0, Math.abs(dx) < Math.abs(dy) * LEVEL ? x0 : x, Math.abs(dy) < Math.abs(dx) * LEVEL ? y0 : y];
  // Se pulsa en el centro, y el borde pasa por donde está la mano: ahí empieza y ahí acaba. La curva de tinta va de medio en medio de los puntos, así que los
  // demás son las esquinas de un polígono que toca el círculo por fuera.
  const r = Math.sqrt(dx * dx + dy * dy), n = Math.ceil(Math.max(FEW, ROUND * Math.sqrt(r), (2 * Math.PI * r) / STEP)), far = r / Math.cos(Math.PI / n), from = Math.atan2(dy, dx), out = [x, y];
  for (let i = 0; i < n; i += 1) { const a = from + (2 * Math.PI * (i + 0.5)) / n; out.push(x0 + far * Math.cos(a), y0 + far * Math.sin(a)); }
  out.push(x, y);
  return out;
}
