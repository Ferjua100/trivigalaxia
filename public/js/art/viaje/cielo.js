// TriviGalaxia · Arte — «Encender el cielo»: EL CIELO DE TODOS. Una figura de 14 estrellas (el 70 % de las 20) que se dibuja sola según se
// llena, un rastro de luz con su banderín en la meta y seis estrellas de propina. La figura es del mapa: ballena, cohete o tren.
//   skyEl(mapa, { goal }) → <svg> con  set(luz 0-1, { calm })   enciende las que toquen · node.nextStar() → la que se encenderá después
//                                      party(on)                la figura cobra vida
import { g, P, C, R, f, stroke, root, defs, starD, spark } from '../core.js';
import { faceNodes, toneOf } from './escenas.js';

const N = 20, RING = 14;
// 14 puntos de la figura, en orden, y 6 de propina. `body`: lo que se rellena; `face`: [x, y, k]; `more`: lo que aparece con la figura entera
const FIGURES = {
  estelar: { name: 'la Ballena', pts: [[104, 158], [136, 98], [204, 66], [286, 60], [362, 84], [424, 122], [474, 108], [520, 46], [548, 118], [512, 176], [440, 170], [352, 212], [246, 222], [150, 206]],
    extra: [[186, 14], [226, 26], [150, 30], [40, 70], [580, 196], [60, 226]], fill: ['#8FC7FF', '#3F6DFF'], face: [186, 132, 25],
    more: () => [P('M150 206L104 158Q180 196 352 212L246 222Z', '#D9ECFF'), P('M300 168Q306 196 340 200Q338 172 322 160Z', '#3F6DFF', stroke('#1B3DBE', 4)), g({ class: 'vm-spout' }, [P('M206 62Q202 30 176 26M206 62Q208 26 238 34', null, stroke('#BFF3FF', 8)), C(170, 22, 6, '#BFF3FF'), C(244, 32, 5, '#BFF3FF')])] },
  solar: { name: 'el Cohete', pts: [[520, 134], [456, 86], [372, 66], [272, 66], [206, 74], [134, 22], [150, 96], [128, 134], [150, 172], [134, 246], [206, 194], [272, 202], [372, 202], [456, 182]],
    extra: [[70, 134], [40, 104], [44, 168], [560, 50], [566, 220], [330, 20]], fill: ['#FFFFFF', '#A9C4FF'], face: [392, 126, 24],
    more: () => [P('M150 104Q86 110 52 134Q86 158 150 164Z', '#FF9A1F', { class: 'vm-flame' }), P('M206 74L134 22L150 96M206 194L134 246L150 172', '#FF7A9A', stroke('#A81650', 4)), R(228, 104, 60, 60, 30, '#35C8F5', stroke('#0B2350', 5)), P('M240 124Q250 110 266 112', null, stroke('#FFFFFF', 5))] },
  juguete: { name: 'el Tren', pts: [[112, 48], [228, 48], [228, 112], [326, 112], [318, 52], [386, 52], [378, 112], [448, 112], [482, 150], [482, 192], [520, 222], [404, 222], [258, 222], [112, 222]],
    extra: [[350, 12], [300, 20], [252, 10], [52, 90], [564, 90], [566, 176]], fill: ['#FFA9C4', '#EE3F7F'], face: [414, 158, 21],
    more: () => [R(134, 70, 70, 58, 10, '#BFF3FF', stroke('#6B1230', 5)), ...[168, 268, 366].map((x) => g(null, [C(x, 224, 30, '#FFD23F', stroke('#7A4B00', 6)), C(x, 224, 9, '#7A4B00')])), R(306, 40, 92, 18, 8, '#FFD23F', stroke('#7A4B00', 4))] },
};

export function skyEl(mapa, { goal = 0.7 } = {}) {
  const F = FIGURES[mapa] ?? FIGURES.estelar, t = toneOf(mapa), d = defs(), svg = root('0 0 600 300', { cls: 'vm-sky' });
  const all = [...F.pts, ...F.extra], close = F.pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join('') + 'Z';
  const glow = d.rad([[0, '#FFE98A', 0.95], [0.45, '#FFD23F', 0.4], [1, '#FFD23F', 0]], 0.5, 0.5, 0.5), gold = d.lin([[0, '#FFFBE0'], [0.55, '#FFD94A'], [1, '#F7A11A']]);
  const figure = g({ class: 'vm-sky__fig' }, [P(close, d.lin([[0, F.fill[0]], [1, F.fill[1]]]), { opacity: 0.92 }), F.more(), g({ transform: `translate(${F.face[0]} ${F.face[1]})` }, [faceNodes(F.face[2], { mood: 'fiesta' })])]);
  const lines = F.pts.map((p, i) => { const q = F.pts[(i + 1) % RING]; return P(`M${p[0]} ${p[1]}L${q[0]} ${q[1]}`, null, { ...stroke(t.line, 4.5), class: 'vm-sky__line' }); });
  const stars = all.map(([x, y], i) => {
    const k = i < RING ? 15 : 11;
    return g({ transform: `translate(${x} ${y})`, class: 'vm-sky__star' }, [
      P(starD(0, 0, k, k * 0.5), t.sky[0], { stroke: t.line, 'stroke-width': 3, 'stroke-linejoin': 'round', opacity: 0.55 }),
      g({ class: 'vm-sky__on' }, [C(0, 0, k * 2.3, glow), P(starD(0, 0.5, k * 1.25, k * 0.66), gold, stroke('#8A5200', 3.2)), i % 3 ? null : spark(k * 1.1, -k * 1.05, k * 0.5)]),
    ]);
  });
  // el rastro: un tubo de luz con su banderín
  const X = 66, WID = 468, gx = X + WID * goal, fill = R(X, 270, WID, 18, 9, d.lin([[0, '#FF9F43'], [0.6, '#FFD23F'], [1, '#FFF6B8']], 0, 0, 1, 0), { class: 'vm-sky__fill' });
  const clip = d.clip(R(X, 270, WID, 18, 9));
  const flag = g({ class: 'vm-sky__flag', transform: `translate(${f(gx)} 0)` }, [P('M0 292V242', null, stroke('#0A0C34', 10)), P('M0 292V242', null, stroke('#FFFFFF', 5)), g({ class: 'vm-sky__cloth' }, [P('M2 240L34 250L2 261Z', '#2FCB7A', stroke('#05361B', 4))])]);
  svg.append(d.el, figure, g(null, lines), g(null, stars), g(null, [R(X - 5, 265, WID + 10, 28, 14, '#070A2A', { stroke: t.line, 'stroke-width': 3 }), g({ 'clip-path': clip }, [fill]), P(`M${X + 12} 275H${X + WID - 12}`, null, stroke('#FFFFFF', 3, { opacity: 0.35 })), flag]));
  let lit = 0;
  svg.set = (light) => {
    lit = Math.max(0, Math.min(N, Math.round(light * N + 0.001)));
    stars.forEach((s, i) => s.classList.toggle('is-on', i < lit));
    lines.forEach((l, i) => l.classList.toggle('is-on', i < RING - 1 ? i + 1 < lit : lit >= RING));
    fill.style.setProperty('--luz', Math.max(0, Math.min(1, light)).toFixed(3));
    const full = light >= goal - 0.001;
    svg.classList.toggle('is-full', full);
    return full;
  };
  svg.nextStar = () => stars[Math.min(lit, N - 1)];
  svg.figure = F.name;
  svg.set(0);
  return svg;
}
