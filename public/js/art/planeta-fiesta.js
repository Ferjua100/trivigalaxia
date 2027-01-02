// TriviGalaxia · Arte — Planeta Fiesta (temporada de Carnaval) y su guardián: las piezas que planets.js coloca.
// Se reconocen por el confeti, las serpentinas y un antifaz de Carnaval con plumas.
import { C, E, P, R, f, g, ink, stroke } from './core.js';

export const withParty = (pack) => pack.id === 'fiesta';
export const PARTY = ['#FF5DA2', '#FFD23F', '#2EC4B6', '#FFFFFF', '#FF8A3D', '#8E7CFF'];

/** Confeti: círculos, papelitos y rizos de colores en los puntos `at` = [[x, y, r]…]. */
export function confetti(rnd, at, cols, edge) {
  return at.map(([x, y, r], i) => {
    const c = cols[i % cols.length], turn = `rotate(${f(rnd.r(0, 180))} ${f(x)} ${f(y)})`, o = { ...stroke(ink(edge, 0.3), 0.9, { 'stroke-opacity': 0.45 }), transform: turn };
    if (i % 3 === 0) return C(x, y, r * 0.62, c, o);
    if (i % 3 === 1) return R(x - r, y - r * 0.42, r * 2, r * 0.84, f(r * 0.2), c, o);
    return P(`M${f(x - r)} ${f(y)}q${f(r * 0.5)} ${f(-r)} ${f(r)} 0t${f(r)} 0`, null, stroke(c, Math.max(1.6, r * 0.42), { transform: turn }));
  });
}
/** Serpentina: cinta que sigue la curva pt(t) ∈ [x, y], t de 0 a 1. */
export function streamer(pt, col, { w = 4.6, edge = '#2A2350', n = 44 } = {}) {
  const line = [];
  for (let i = 0; i <= n; i++) line.push(pt(i / n).map(f).join(' '));
  const d = `M${line.join('L')}`;
  return [P(d, null, stroke(ink(edge, 0.4), w + 2.4)), P(d, null, stroke(col, w)), P(d, null, stroke('#FFFFFF', f(w * 0.28), { opacity: 0.55, 'stroke-dasharray': `${f(w * 0.6)} ${f(w * 2.4)}` }))];
}
/** Antifaz centrado en (0,0), con los ojos en (±15, 0). `holes`: color de los huecos (null si detrás hay ojos); `plume`: tres colores de pluma, o null. */
export function eyeMask({ cloth, trim, holes = null, plume = null }) {
  const line = ink(trim, 0.5);
  const feather = (rot, col, L) => g({ transform: `translate(26 -9) rotate(${rot})` }, [
    P(`M0 2C-7-6-7-${L - 8} 0-${L}C7-${L - 8} 7-6 0 2Z`, col, stroke(ink(col, 0.45), 1.8)), P(`M0-2V-${L - 5}`, null, stroke('#FFFFFF', 1.2, { opacity: 0.7 })),
  ]);
  return [
    plume ? [feather(54, plume[2], 23), feather(30, plume[1], 28), feather(6, plume[0], 31)] : null,
    P('M-34-5C-31-15-12-14 0-7C12-14 31-15 34-5C37 5 29 14 17 12C9 11 5 5 0 5C-5 5-9 11-17 12C-29 14-37 5-34-5Z', cloth, stroke(line, 2.4)),
    P('M-29-6C-26-12-13-11-4-7', null, stroke('#FFFFFF', 1.6, { opacity: 0.65 })),
    holes ? [-1, 1].map((sg) => E(sg * 15, 0.5, 8.4, 5.6, holes, { ...stroke(line, 1.6), transform: `rotate(${sg * -8} ${sg * 15} 0.5)` })) : null,
    g({ fill: '#FFFFFF', ...stroke(line, 1) }, [C(-30.5, -2, 1.9), C(30.5, -2, 1.9), C(0, -1.2, 2.2)]),
  ];
}
