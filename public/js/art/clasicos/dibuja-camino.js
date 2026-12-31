// Clásicos · DIBUJA Y ADIVINA: el camino «del estuche al marco» (docs/DIBUJA.md). Una raya de cera en una hoja de dibujo; cada casilla es un borrón.
//
//   caminoEl({ len, types, together, teams, turn, alto, to })   el camino entero, de 4 × 3, como la lámina: ocupa su mismo sitio. `alto`: para un móvil de pie; lo dice `caminoAlto(ancho, alto)` de la pantalla
//     `to`: la casilla a la que va quien ha tirado
//     teams  [{ id, at, name }]  las fichas; `turn`, el sitio en esa lista de quien tiene el turno (null: nadie; 'all': todos a la vez)
//     → un <div> con .move(i, at, { ms }): la ficha `i` va casilla a casilla hasta `at`; devuelve una promesa
//   tiraEl({ len, types, together, teams, turn })               lo mismo en una tira estrecha, para tenerlo a la vista mientras se dibuja
//
// El dibujo es un SVG; las fichas son HTML puesto encima en tanto por ciento, para que al moverse solo cambie `transform`.
// Lleva escrito dónde está cada equipo: no hace falta ver el dibujo para saberlo.
import { P, C, E, R, g, root, defs, stroke, rng, shade } from '../core.js';
import { along, kit, smooth } from '../crucigramas/kit.js';
import { h, listText, reducedMotion } from '/js/core/dom.js';
import { path } from '/shared/clasicos/dibuja/opciones.js';
import { BORRONES, borronEl, equipoEl, estucheEl, garabatos, marcoEl } from './dibuja.js';

/** Los puntos de la curva: filas de lado a lado, de abajo arriba. Con filas impares, el marco queda arriba a la derecha. */
function curva(alto) {
  const W = alto ? 640 : 1180, H = alto ? 1010 : 885, rows = 5, x0 = alto ? 92 : 156, x1 = W - x0, top = alto ? 150 : 146, bottom = H - (alto ? 96 : 104), gap = (bottom - top) / (rows - 1), pts = [];
  for (let r = 0; r < rows; r += 1) {
    const y = bottom - r * gap, right = r % 2 === 0, a = right ? x0 : x1, b = right ? x1 : x0, bow = right ? 14 : -14, first = r === 0 ? (alto ? 118 : 150) : 0, last = r === rows - 1 ? (alto ? 112 : 128) : 0, dir = right ? 1 : -1;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) pts.push([a + dir * first + (b - a - dir * (first + last)) * t, y + Math.sin(t * Math.PI * 2) * bow]);
    if (r < rows - 1) pts.push([b + dir * (alto ? 44 : 78), y - gap / 2]);
  }
  return { W, H, pts, start: [x0 - (alto ? 2 : 30), bottom], goal: [x1 + (alto ? 6 : 30), top] };
}
/** Las casillas, repartidas a distancias iguales por la curva: de la 1 a la última antes del marco. */
function sitios(pts, n) {
  const fine = [{ x: pts[0][0], y: pts[0][1] }, ...along(pts, 4)], step = (fine.length - 1) / Math.max(1, n - 1);
  return { list: Array.from({ length: n }, (_, i) => fine[Math.min(fine.length - 1, Math.round(i * step))]), gap: step * 4 };
}
const DUDAS = [[3, 150, 60, -8, 1.5], [4, 420, 52, 10, 1.4], [1, 760, 50, 0, 1.5], [2, 330, 226, 6, 1.5], [6, 620, 224, 8, 1.5], [0, 900, 222, -12, 1.4], [5, 300, 386, 0, 1.6], [7, 560, 384, -6, 1.5], [3, 830, 386, 10, 1.5], [1, 280, 544, 0, 1.6], [4, 590, 542, -10, 1.4], [0, 880, 542, 10, 1.4], [2, 470, 702, 6, 1.5], [6, 760, 702, 0, 1.6], [5, 1090, 842, 0, 1.4]];
const DUDAS_ALTO = [[3, 200, 60, -8, 1.5], [0, 330, 250, 6, 1.5], [4, 90, 256, -10, 1.4], [2, 320, 440, 0, 1.6], [5, 560, 440, 0, 1.6], [6, 320, 634, 6, 1.5], [1, 90, 640, 0, 1.6], [7, 330, 826, -6, 1.5], [4, 566, 834, 12, 1.4]];
const COLORES = ['#F2A7C3', '#9BD0F5', '#F5CF7A', '#A9DDB4', '#C9B4F0'];

const nombres = (teams, len) => listText(teams.map((t) => `${t.name ?? t.id}, en la ${t.at}`)) + `. El marco está en la ${len}.`;

/** ¿De pie? Solo en un móvil con sitio a lo alto: en los bajitos, tumbado salen las casillas más grandes. */
export const caminoAlto = (width, height) => width < 600 && height >= 600;
export function caminoEl({ len, types, together = 'some', teams = [], turn = null, alto = false, to = null }) {
  const { W, H, pts, start, goal } = curva(alto), all = path({ len, types, together }), { list, gap } = sitios(pts, len - 1), d = defs(), k = kit(d), q = rng('camino'), s = root(`0 0 ${W} ${H}`, { cls: 'dib-camino__hoja' });
  const size = Math.min(alto ? 88 : 92, gap * 0.92), way = smooth([[start[0] + 40, start[1] + 4], ...pts, [goal[0] - 30, goal[1] + 10]]), rough = (dx, dy, w, c, o) => P(way, null, stroke(c, w, { opacity: o, transform: `translate(${dx} ${dy})` }));
  s.append(...[d.el, R(0, 0, W, H, 0, '#FFFDF4'),
    // la hoja: cuadrícula muy floja y garabatos de colores
    P(Array.from({ length: Math.ceil(W / 40) }, (_, i) => `M${i * 40} 0V${H}`).join('') + Array.from({ length: Math.ceil(H / 40) }, (_, i) => `M0 ${i * 40}H${W}`).join(''), null, stroke('#D9E3F2', 1.4, { opacity: 0.7 })),
    ...(alto ? DUDAS_ALTO : DUDAS).map((x, i) => garabatos([x], COLORES[i % 5], 3.4, 0.9)),
    // la raya de cera
    rough(0, 7, 34, '#CDBFE8', 0.5), rough(0, 0, 32, '#BFA6EE', 1), rough(-2, -5, 18, '#D3C1F7', 1), rough(2, 6, 5, '#A98CE0', 0.8), rough(0, 0, 3.4, '#FFFFFF', 0.85)].flat());
  s.querySelectorAll('path').forEach((p, i, a) => { if (i === a.length - 1) p.setAttribute('stroke-dasharray', '2 16'); });
  // migas de cera a los lados
  s.append(g(null, along(pts, 26).map(({ x, y, a }) => { const r = (a * Math.PI) / 180, v = (q.r(0, 1) > 0.5 ? 1 : -1) * q.r(19, 25); return C(x - Math.sin(r) * v, y + Math.cos(r) * v, q.r(1.2, 2.8), '#BFA6EE', { opacity: 0.8 }); })));
  const nested = (node, x, y, w, vb) => { const [, , vw, vh] = vb ?? node.getAttribute('viewBox').split(' ').map(Number), hh = (w * vh) / vw; node.setAttribute('x', x - w / 2); node.setAttribute('y', y - hh / 2); node.setAttribute('width', w); node.setAttribute('height', hh); node.removeAttribute('class'); return node; };
  for (const [i, spot] of list.entries()) {
    const at = i + 1, sq = all[at], id = sq.all ? 'todos' : sq.type;
    s.append(E(spot.x, spot.y + size * 0.36, size * 0.34, size * 0.1, '#5B4691', { opacity: 0.18 }), nested(borronEl(id, { seed: at }), spot.x, spot.y, size * (sq.all ? 1.06 : 1)));
    if (at === to) s.append(P(`M${spot.x - size * 0.62} ${spot.y}a${size * 0.62} ${size * 0.62} 0 1 1 0 .01`, null, stroke('#E8324F', 6, { 'stroke-dasharray': '16 12' })));
  }
  s.append(nested(estucheEl(), start[0] - (alto ? 4 : 0), start[1] - 6, alto ? 138 : 166), nested(marcoEl(), goal[0], goal[1] - (alto ? 14 : 16), alto ? 172 : 196));
  const spots = [{ x: start[0], y: start[1] + 4 }, ...list, { x: goal[0], y: goal[1] + 26 }], pct = (v, of) => `${((v / of) * 100).toFixed(3)}%`;
  const fichas = teams.map((t, i) => h('span.dib-ficha', { class: { 'es-turno': turn === 'all' || i === turn }, dataset: { team: t.id } }, equipoEl(t.id)));
  const el = h('div.dib-camino', { class: { 'es-alto': alto }, role: 'img', aria: { label: nombres(teams, len) }, style: { aspectRatio: `${W} / ${H}`, '--ficha': pct(alto ? 84 : 88, W) } }, s, fichas);
  const ats = teams.map((t) => t.at);
  /** Si coinciden dos o más en una casilla, se ponen en abanico. */
  const place = () => fichas.forEach((node, i) => {
    const same = ats.map((at, j) => [at, j]).filter(([at]) => at === ats[i]).map(([, j]) => j), k2 = same.indexOf(i) - (same.length - 1) / 2, spot = spots[ats[i]];
    node.style.left = pct(spot.x + k2 * (alto ? 46 : 52), W); node.style.top = pct(spot.y - size * 0.34 + Math.abs(k2) * 5, H); node.style.zIndex = String(i === turn ? 9 : 2 + i);
  });
  place();
  el.move = async (i, at, { ms = 180 } = {}) => {
    const node = fichas[i], from = ats[i];
    if (!reducedMotion() && at > from && node.animate) {
      const box = el.getBoundingClientRect(), sx = box.width / W, sy = box.height / H, end = spots[at], frames = [];
      for (let n = from; n <= at; n += 1) { frames.push({ transform: `translate(-50%, -84%) translate(${(spots[n].x - end.x) * sx}px, ${(spots[n].y - end.y) * sy}px)` }); if (n < at) frames.push({ transform: `translate(-50%, -84%) translate(${((spots[n].x + spots[n + 1].x) / 2 - end.x) * sx}px, ${((spots[n].y + spots[n + 1].y) / 2 - end.y - 46) * sy}px)` }); }
      ats[i] = at; place();
      await node.animate(frames, { duration: ms * (at - from), easing: 'ease-in-out' }).finished.catch(() => {});
    } else { ats[i] = at; place(); }
    el.setAttribute('aria-label', nombres(teams.map((t, j) => ({ ...t, at: ats[j] })), len));
  };
  return el;
}

/** La tira: una raya con un punto por casilla. Los borrones no caben, así que las de «¡Todos a la vez!» van más grandes y con estrella. */
export function tiraEl({ len, types, together = 'some', teams = [], turn = null }) {
  const W = 460, H = 74, x0 = 54, x1 = 402, y = 50, all = path({ len, types, together }), at = (n) => x0 + ((x1 - x0) * n) / len, d = defs(), k = kit(d), s = root(`0 0 ${W} ${H}`, { cls: 'dib-tira__raya' });
  const step = (x1 - x0) / len, small = Math.max(3.4, Math.min(6.4, step * 0.36));
  s.append(d.el, P(`M${x0 - 14} ${y}H${x1 + 12}`, null, stroke('#2B1A66', 15)), P(`M${x0 - 14} ${y}H${x1 + 12}`, null, stroke('#BFA6EE', 9.5)));
  for (let n = 1; n < len; n += 1) { const sq = all[n], c = sq.all ? BORRONES.todos : BORRONES[sq.type] ?? BORRONES.lista; s.append(C(at(n), y, small + (sq.all ? 1.6 : 0), c, { stroke: '#2B1A66', 'stroke-width': 1.8 })); if (sq.all) s.append(C(at(n), y, 1.9, shade(c, 0.6))); }
  const put = (node, x, yy, w) => { const [, , vw, vh] = node.getAttribute('viewBox').split(' ').map(Number); node.setAttribute('x', x); node.setAttribute('y', yy); node.setAttribute('width', w); node.setAttribute('height', (w * vh) / vw); node.removeAttribute('class'); s.append(node); };
  put(estucheEl(), 2, y - 25, 44); put(marcoEl(), W - 52, y - 34, 50);
  const same = (i) => teams.map((t, j) => [t.at, j]).filter(([v]) => Math.abs(v - teams[i].at) * step < 24).map(([, j]) => j);
  return h('div.dib-tira', { role: 'img', aria: { label: nombres(teams, len) } }, s, teams.map((t, i) => { const group = same(i), off = group.length > 1 ? (group.indexOf(i) - (group.length - 1) / 2) * Math.max(0, 26 - step * 0.4) : 0; return h('span.dib-ficha', { class: { 'es-turno': turn === 'all' || i === turn }, style: { left: `${((at(t.at) + off) / W) * 100}%`, zIndex: i === turn ? 5 : 1 + i } }, equipoEl(t.id)); }));
}
