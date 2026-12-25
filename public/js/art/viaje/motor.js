// TriviGalaxia · Arte — «A todo motor»: LA NAVE DE TODOS. Va dentro toda la gente (cada avatar en su ventanilla) y Lumi pilota. Debajo, un
// motor por respuesta: dormido hasta que se enciende. El modelo es del mapa: de aventuras, con paneles o de hojalata y cuerda.
//   shipEl(mapa, { of, crew: [avatares] }) → <svg> con  set(encendidos)   ·  launch(on)
import { g, P, C, E, R, f, stroke, root, defs, tint, shade, starD, eye } from '../core.js';
import { useLumi, avatarUse } from '../tablero/piezas.js';
import { nest } from '../tablero/base.js';

const PAINT = {
  estelar: { hull: ['#FFFFFF', '#D5D9FF', '#8F98E8'], band: '#EE3F7F', fin: '#6C4DF6', edge: '#232B63', nozzle: '#8F78FF' },
  solar: { hull: ['#F4FCFF', '#C2E6F7', '#6FA9D8'], band: '#FF9F43', fin: '#1F8FBE', edge: '#0B2350', nozzle: '#5CCBF7' },
  juguete: { hull: ['#FFE9C6', '#F0C98E', '#C98B4E'], band: '#0FA391', fin: '#EE3F7F', edge: '#5A3212', nozzle: '#FF7A9A' },
};
const HULL = 'M70 116C70 66 120 44 220 40H392C486 42 556 84 574 132C560 178 486 204 392 206H176C110 206 70 176 70 116Z';

export function shipEl(mapa, { of = 4, crew = [] } = {}) {
  const c = PAINT[mapa] ?? PAINT.estelar, d = defs(), svg = root('-28 -46 634 376', { cls: 'vm-ship' }), I = c.edge;
  const hull = d.lin([[0, c.hull[0]], [0.5, c.hull[1]], [1, c.hull[2]]]), clip = d.clip(P(HULL)), people = crew.slice(0, 6), n = Math.max(1, people.length);
  const r = Math.min(30, 118 / n + 12), step = Math.min(72, 268 / n), x0 = 262 - step * (n - 1) / 2;
  const windows = people.map((a, i) => { const x = x0 + i * step; const av = nest(avatarUse(a), x - r, 116 - r, r * 2); return g({ class: 'vm-ship__win' }, [C(x, 116, r + 7, c.band, stroke(I, 4)), C(x, 116, r, '#BFF3FF'), g({ class: 'vm-ship__pas' }, [av]), P(`M${f(x - r * 0.62)} ${f(116 - r * 0.42)}Q${f(x - r * 0.3)} ${f(116 - r * 0.86)} ${f(x + r * 0.16)} ${f(116 - r * 0.84)}`, null, stroke('#FFFFFF', 4, { opacity: 0.85 }))]); });
  const model = {
    estelar: () => [P('M150 58L96 4Q86 -2 88 14L104 92Z', c.fin, stroke(I, 5)), P(starD(334, 178, 13, 6.4), '#FFD23F', stroke('#7A4B00', 3))],
    solar: () => [g({ transform: 'translate(120 40) rotate(-14)' }, [P('M0 20V-8', null, stroke(I, 9)), R(-74, -46, 148, 42, 6, '#2B62D8', stroke(I, 5)), P('M-37 -46V-4M0 -46V-4M37 -46V-4M-74 -25H74', null, stroke('#9FE8FF', 3)), P('M-64 -38L-44 -38', null, stroke('#FFFFFF', 4, { opacity: 0.7 }))])],
    juguete: () => [g({ transform: 'translate(62 118)' }, [R(-26, -7, 40, 14, 5, '#E8B02E', stroke('#7A4B00', 4)), g({ class: 'vm-ship__key' }, [P('M-30 0C-52 -44 -84 -30 -78 -6C-76 0 -76 0 -78 6C-84 30 -52 44 -30 0Z', '#FFD23F', stroke('#7A4B00', 5)), C(-62, -14, 6, '#7A4B00'), C(-62, 14, 6, '#7A4B00')])]), P('M230 42Q236 120 226 206M420 44Q432 120 420 204', null, stroke(c.hull[2], 4, { opacity: 0.6 })), ...[[92, 110], [250, 52], [250, 196], [440, 58], [440, 192]].map(([x, y]) => C(x, y, 4.5, '#8A5424'))],
  }[mapa] ?? (() => []);
  // los motores: tobera con carita; dormida o soplando
  const total = Math.max(1, Math.min(14, of)), gap = Math.min(66, 392 / total), k = Math.min(1, gap / 50), mx = 300 - gap * (total - 1) / 2;
  const fire = d.lin([[0, '#FFFBD1'], [0.35, '#FFD23F'], [0.75, '#FF7A1F'], [1, '#FF5B5B', 0]]);
  const motors = Array.from({ length: total }, (_, i) => {
    const x = mx + i * gap, y = 210 - Math.abs(x - 300) * 0.03;
    return g({ transform: `translate(${f(x)} ${f(y)}) scale(${f(k * 100) / 100})`, class: 'vm-motor' }, [
      g({ class: 'vm-motor__fire' }, [P('M-19 34Q-30 74 0 118Q30 74 19 34Z', fire), P('M-9 34Q-13 58 0 82Q13 58 9 34Z', '#FFFDEB')]),
      P('M-14 -4H14L24 36Q0 44 -24 36Z', c.nozzle, stroke(I, 5)), P('M-13 6L-18 30', null, stroke(tint(c.nozzle, 0.7), 5, { opacity: 0.8 })), E(0, 37, 23, 6, shade(c.nozzle, 0.55), stroke(I, 4)),
      g({ class: 'vm-motor__zz' }, [eye(-7, 15, 4, { mood: 'closed', color: I }), eye(7, 15, 4, { mood: 'closed', color: I })]),
      g({ class: 'vm-motor__ey' }, [eye(-7, 14, 4.4, { color: I }), eye(7, 14, 4.4, { color: I }), E(0, 24, 4, 3.4, I)]),
    ]);
  });
  const body = g({ class: 'vm-ship__body' }, [
    model(), g(null, motors),
    P(HULL, hull, stroke(I, 6)),
    g({ 'clip-path': clip }, [R(40, 168, 560, 16, 0, c.band), R(40, 188, 560, 40, 0, shade(c.hull[2], 0.12), { opacity: 0.55 }), P('M110 78Q150 58 240 56H390', null, stroke('#FFFFFF', 9, { opacity: 0.85 }))]),
    // la cabina, con Lumi al volante
    P('M424 62C486 66 530 92 548 126L424 146Z', '#17205C', stroke(I, 5)), g({ transform: 'translate(424 54)', 'clip-path': d.clip(P('M2 10C62 14 104 40 122 72L2 90Z')) }, [useLumi(84)]), P('M424 62C486 66 530 92 548 126L424 146Z', '#8FE3FF', { opacity: 0.22, stroke: I, 'stroke-width': 5, 'stroke-linejoin': 'round' }), P('M444 76Q488 84 514 106', null, stroke('#FFFFFF', 6, { opacity: 0.75 })),
    windows,
    g({ class: 'vm-ship__horn' }, [P('M572 124Q592 120 594 132Q592 146 572 140Z', c.band, stroke(I, 5))]),
  ]);
  svg.append(d.el, E(300, 318, 190, 11, '#03051C', { opacity: 0.35, class: 'vm-ship__shade' }), g({ class: 'vm-ship__fly' }, [g({ class: 'vm-ship__lift' }, [body])]));
  svg.set = (on) => { const was = motors.filter((m) => m.classList.contains('is-on')).length; motors.forEach((m, i) => m.classList.toggle('is-on', i < on)); svg.style.setProperty('--sube', f(Math.min(1, on / total) * 100) / 100); return motors.slice(was, on); };
  svg.launch = (yes) => { svg.classList.toggle('is-gone', !!yes); };
  svg.set(0);
  return svg;
}
