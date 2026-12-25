// TriviGalaxia · Arte — «Luces falsas»: LOS FAROLES. Cada uno con su color y su figura (▲◆●■), colgado de su mapa y con cara de estar encantado
// de dar luz. Al apagarlo resopla, suelta una nubecilla y se echa a dormir; el bueno, si lo tocan, pega un respingo y brilla más.
//   lampEl(mapa, i) → <svg> con  set('on' | 'wait' | 'off' | 'good')
import { g, P, C, E, R, stroke, root, defs, tint, ink, starD, spark } from '../core.js';
import { faceNodes } from './escenas.js';

const COLORS = ['#EE3F7F', '#3F6DFF', '#EE7A0E', '#0FA391'], SHAPES = ['triangulo', 'rombo', 'circulo', 'cuadrado'];
const MARK = { triangulo: 'M0 -9L10 8H-10Z', rombo: 'M0 -11L10 0L0 11L-10 0Z', circulo: 'M-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0', cuadrado: 'M-8 -8H8V8H-8Z' };

export function lampEl(mapa, i) {
  const c = COLORS[i % 4], I = ink(c), d = defs(), svg = root('0 0 200 170', { cls: 'vm-lamp' });
  const caps = {
    estelar: () => [P('M100 0V20', null, stroke('#B7C4FF', 5, { 'stroke-dasharray': '2 9' })), P('M60 42Q62 18 100 16Q138 18 140 42Z', c, stroke(I, 5)), ...[72, 100, 128].map((x) => P(`M${x} 138q-7 12 0 20t0 12`, null, stroke(tint(c, 0.35), 6)))],
    solar: () => [P('M100 0V20', null, stroke('#9FE8FF', 5)), E(100, 34, 56, 12, tint(c, 0.25), stroke(I, 5)), P('M70 30Q74 14 100 13Q126 14 130 30Z', c, stroke(I, 5)), P('M66 140Q100 160 134 140L124 152Q100 164 76 152Z', c, stroke(I, 5))],
    juguete: () => [P('M100 0V18', null, stroke('#FFE3B8', 6)), R(62, 16, 76, 24, 9, '#E8B878', stroke('#6B3F16', 5)), P('M76 24H124', null, stroke('#FFE9C6', 4, { opacity: 0.8 })), R(70, 138, 60, 18, 8, '#E8B878', stroke('#6B3F16', 5)), C(100, 160, 6, c, stroke(I, 4))],
  };
  const glass = d.rad([[0, '#FFFEF0'], [0.45, tint(c, 0.72)], [1, tint(c, 0.12)]], 0.42, 0.34, 0.75), dull = d.rad([[0, '#9BA0C8'], [1, '#454A78']], 0.4, 0.34, 0.8);
  const face = g({ transform: 'translate(100 84)' });
  svg.append(d.el, C(100, 92, 98, d.rad([[0, '#FFF3B0', 0.9], [0.4, tint(c, 0.4), 0.5], [1, c, 0]], 0.5, 0.5, 0.5), { class: 'vm-lamp__glow' }), g({ class: 'vm-lamp__sw' }, [
    (caps[mapa] ?? caps.estelar)(),
    E(100, 92, 54, 50, glass, { ...stroke(I, 5.5), class: 'vm-lamp__lit' }), E(100, 92, 54, 50, dull, { ...stroke('#1D2150', 5.5), class: 'vm-lamp__dull' }),
    P('M62 78Q70 56 92 52', null, stroke('#FFFFFF', 7, { opacity: 0.8 })), face,
    g({ transform: 'translate(100 32)' }, [C(0, 0, 15, '#FFFFFF', stroke(I, 4)), P(MARK[SHAPES[i % 4]], c)]),
  ]), g({ class: 'vm-lamp__puff' }, [C(88, 22, 15, '#E9ECFF'), C(108, 12, 19, '#FFFFFF'), C(124, 26, 13, '#D5D9FF')]), g({ class: 'vm-lamp__rays' }, [spark(22, 40, 15, '#FFF3B0'), spark(180, 34, 18, '#FFF3B0'), spark(176, 132, 12, '#FFFFFF'), P(starD(28, 126, 12, 6), '#FFD23F')]));
  svg.set = (s) => { if (svg.dataset.s === s) return; svg.dataset.s = s; face.replaceChildren(faceNodes(21, { mood: { on: i % 2 ? 'feliz' : 'pillo', wait: 'esfuerzo', off: 'sueno', good: 'susto' }[s] ?? 'feliz' })); };
  svg.set('on');
  return svg;
}
