// Clásicos · A QUIÉN LE TOCA (contrato: docs/CLASICOS.md §10.4). Funciones puras, sin DOM: se prueban en tests/unit/clasicos-mesa.test.js.
//
//   turnOf(room)  → asiento o null     a quién le toca ahora. En pausa y entre rondas, a nadie
//   beamTo(L, i)  → { x, y, r, length, tip }     el haz que lo señala: su giro y hasta dónde llega. `L`: lo que da layout(); `i`: su lugar en L.seats; -1, yo
//
// En su propio archivo: `mesa.js` se pide con import(), y una pestaña abierta con la versión de antes puede tener ya `voz.js` (docs/CLIENT.md §4.10 quater).
const round = (n) => Math.round(n * 10) / 10;

export const turnOf = (room) => (room.phase === 'playing' && room.state.phase !== 'end' ? room.clock?.seat ?? room.state.turn : null);
/** Dónde entra en una caja (centro y medio lado) la línea que sale de `o` hacia (ux, uy): su distancia, o infinito si no la toca. */
const enters = (o, ux, uy, { x, y, hw, hh }) => {
  const a = [(x - hw - o.x) / ux, (x + hw - o.x) / ux].sort((p, q) => p - q), b = [(y - hh - o.y) / uy, (y + hh - o.y) / uy].sort((p, q) => p - q), near = Math.max(a[0], b[0]);
  return near > 0 && near <= Math.min(a[1], b[1]) ? near : Infinity;
};
/**
 * El haz de luz que señala a quien le toca: de dónde sale (x, y), sus grados (0, a la derecha; 90, hacia mí), su largo y si le cabe la punta.
 * Sale del centro; si las pilas lo taparían casi entero, de la altura de su cara. Acaba justo antes de su cara y su placa, o en el borde si me toca a mí.
 */
export function beamTo(L, i) {
  const { center, seats, deck, pile } = L, s = seats[i];
  if (!s) return { ...center, r: 90, length: round(L.mine.tail - center.y), tip: L.mine.tip };
  const { face, plate } = s.turn;
  const piles = [deck, pile].map((p) => ({ x: p.x, y: p.y + p.w * 0.17, hw: p.w / 2 + 4, hh: p.w * 0.92 }));
  const from = (o) => {
    const far = Math.hypot(face.x - o.x, face.y - o.y) || 1, ux = (face.x - o.x) / far || 1e-6, uy = (face.y - o.y) / far || 1e-6, length = Math.max(0, Math.min(enters(o, ux, uy, face), enters(o, ux, uy, plate), far) - 4);
    let seen = 4;                             // lo que se ve, desde la punta hasta la primera pila
    while (seen < length && !piles.some((p) => Math.abs(o.x + ux * (length - seen) - p.x) < p.hw + 6 && Math.abs(o.y + uy * (length - seen) - p.y) < p.hh + 6)) seen += 4;
    return { x: round(o.x), y: round(o.y), r: round((Math.atan2(uy, ux) * 180) / Math.PI), length: round(length), tip: seen > 24, seen };
  };
  const straight = from(center), level = straight.seen < 64 ? from({ x: center.x, y: face.y }) : straight;
  return level.seen > straight.seen + 8 ? level : straight;
}
