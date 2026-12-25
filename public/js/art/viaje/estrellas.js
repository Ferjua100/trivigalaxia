// TriviGalaxia · Arte — «Estrellas dormidas»: LAS ESTRELLAS, azules (redondas, con gorro) o naranjas (picudas, con antifaz): se distinguen por la
// forma y no solo por el color. Duermen, espían con un ojo cuando se las elige y se despiertan de golpe.
//   sleeperEl('azul' | 'naranja', { mood }) → <svg> con  set('sueno' | 'guino' | 'fiesta' | 'susto')
import { g, P, R, stroke, root, defs, starD, ink, tint } from '../core.js';
import { faceNodes, nightcap } from './escenas.js';

const LOOK = { azul: ['#D7EBFF', '#5AA2FF', '#2456D6'], naranja: ['#FFF0CF', '#FFA62B', '#DB6A00'] };
export function sleeperEl(tone, { mood = 'sueno' } = {}) {
  const c = LOOK[tone] ?? LOOK.azul, I = ink(c[2]), d = defs(), svg = root('-4 -30 168 170', { cls: `vm-star vm-star--${tone}` }), blue = tone === 'azul';
  const face = g({ transform: 'translate(80 82)' });
  svg.append(d.el, g({ class: 'vm-star__body' }, [
    P(starD(80, 80, 60, blue ? 40 : 30, 5), d.rad([[0, c[0]], [0.5, c[1]], [1, c[2]]], 0.38, 0.28, 0.85), { ...stroke(I, 6), 'stroke-width': blue ? 14 : 8 }),
    P(starD(80, 80, 60, blue ? 40 : 30, 5), d.rad([[0, c[0]], [0.5, c[1]], [1, c[2]]], 0.38, 0.28, 0.85), stroke(c[1], blue ? 5 : 2)),
    P('M48 70Q54 58 66 54', null, stroke('#FFFFFF', 6, { opacity: 0.75 })), face,
    blue ? g({ transform: 'translate(84 36) rotate(10)', class: 'vm-star__cap' }, [nightcap(62, '#8F78FF')])
      : g({ transform: 'translate(80 48) rotate(-5)', class: 'vm-star__cap' }, [P('M-46 -4Q0 -18 46 -4', null, stroke(I, 6)), R(-34, -14, 68, 24, 12, '#FF7AB6', stroke(I, 5)), P('M-22 -5H-6M6 -5H22', null, stroke('#FFFFFF', 4))]),
  ]), g({ class: 'vm-star__zz' }, [P('M122 40H138L122 58H138', null, stroke(I, 9)), P('M122 40H138L122 58H138', null, stroke('#FFFFFF', 5)), g({ class: 'vm-star__z2' }, [P('M142 14H154L142 28H154', null, stroke(I, 8)), P('M142 14H154L142 28H154', null, stroke(tint(c[1], 0.7), 4))])]));
  svg.set = (m) => { if (svg.dataset.s === m) return svg; svg.dataset.s = m; face.replaceChildren(faceNodes(19, { mood: m })); return svg; };
  return svg.set(mood);
}
