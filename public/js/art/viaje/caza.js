// TriviGalaxia · Arte — «Caza el cometa»: LOS COMETAS. Cuatro personajes distintos (cresta de fuego propia) que se asoman por encima de la tarjeta
// que llevan a cuestas; en el mapa de juguete van a cuerda y en el solar, con gafas de sol. Al pillarlos: o fiesta, o pedorreta.
//   cometEl(mapa, i) → <svg> con  set('pillo' | 'fiesta' | 'guasa' | 'feliz')      netEl()  la red de cazar
import { g, P, C, E, stroke, root, defs, tint, ink } from '../core.js';
import { faceNodes } from './escenas.js';

const COLORS = [['#8FE3FF', '#1FA8E0'], ['#FFC2E2', '#E0559F'], ['#C9F7A8', '#4FB03A'], ['#FFE08A', '#F08A00']];
const HAIR = [
  'M52 62C36 30 48 8 74 2C66 18 78 24 88 12C96 -2 120 -2 132 8C118 10 118 24 130 30C142 38 146 52 146 66Z',
  'M52 62C30 50 26 22 44 8C48 26 60 30 66 20C70 4 88 -4 100 -2C94 12 104 22 116 14C128 6 144 8 154 18C138 24 146 44 146 66Z',
  'M52 62C40 44 34 20 56 -2C58 16 72 20 80 10C84 0 92 -6 102 -8C100 8 112 14 120 6C126 0 138 -2 148 2C140 16 152 40 146 66Z',
  'M52 62C44 46 28 40 24 22C40 30 52 24 54 6C68 16 80 12 88 -6C100 8 112 12 124 0C126 18 140 24 158 16C152 34 146 48 146 66Z',
];
export function cometEl(mapa, i) {
  const [hi, c] = COLORS[i % 4], I = ink(c), d = defs(), svg = root('0 0 200 120', { cls: 'vm-comet' }), face = g({ transform: 'translate(100 74)' });
  svg.append(d.el, g({ class: 'vm-comet__hair' }, [P(HAIR[i % 4], d.lin([[0, '#FFFFFF'], [0.45, hi], [1, c]]), stroke(I, 5)), P(HAIR[i % 4], d.lin([[0, '#FFFFFF', 0.9], [1, '#FFFFFF', 0]]), { transform: 'translate(35 26) scale(.65)' })]),
    mapa === 'juguete' ? g({ transform: 'translate(150 78)' }, [g({ class: 'vm-comet__key' }, [P('M0 0H14M14 0C22 -20 40 -14 38 0C40 14 22 20 14 0Z', '#FFD23F', stroke('#7A4B00', 5))])]) : null,
    C(100, 78, 50, d.rad([[0, '#FFFFFF'], [0.35, hi], [1, c]], 0.36, 0.28, 0.85), stroke(I, 5)), P('M66 62Q72 46 90 40', null, stroke('#FFFFFF', 6, { opacity: 0.85 })), face,
    // las manitas que agarran la tarjeta
    E(58, 112, 13, 9, tint(c, 0.35), stroke(I, 4.5)), E(142, 112, 13, 9, tint(c, 0.35), stroke(I, 4.5)));
  svg.set = (m) => {
    if (svg.dataset.s === m) return svg;
    svg.dataset.s = m; face.replaceChildren(faceNodes(18, { mood: m }));
    if (mapa === 'solar' && m === 'pillo') face.append(P('M-32 -9H32M-29 -9Q-29 9 -16 9T-4 -9M4 -9Q4 9 17 9T29 -9', '#1D1747', stroke('#1D1747', 4)), P('M-24 -4L-18 3M10 -4L16 3', null, stroke('#7BE7F7', 3)));
    return svg;
  };
  return svg.set('pillo');
}
/** La red: se cierra sobre el cometa que se toca. */
export const netEl = () => { const s = root('0 0 120 120', { cls: 'vm-net' }); s.append(P('M20 40Q60 118 100 40Z', '#FFFFFF', { opacity: 0.35 }), P('M32 44Q50 92 60 96M88 44Q70 92 60 96M60 42V98M26 58H94M36 76H84', null, stroke('#FFFFFF', 3.5)), E(60, 40, 42, 12, null, stroke('#8A5424', 8)), E(60, 40, 42, 12, null, stroke('#F0C98E', 4)), P('M100 36L118 6', null, stroke('#8A5424', 10)), P('M100 36L118 6', null, stroke('#F0C98E', 5))); return s; };
