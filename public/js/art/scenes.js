// TriviGalaxia · Arte — escenas e ilustraciones grandes reutilizables.
//   rocketEl({ size, animated, title, colors, flame })        cohete
//   ufoEl({ size, animated, title, color, beam })             platillo con pasajero
//   podiumEl({ first, second, third, size, animated, title }) podio (acepta nodos de avatar)
//   emptyStateEl(kind, { size, animated, title })             estados vacíos con Lumi  · EMPTY_KINDS
//   trophyEl(leagueId, { size, animated, title })             trofeo de cada liga de LEAGUES
//   chestEl(chestId, { open, size, animated, title })         cofres (reexportado de chest.js)
//   wheelEl(sectors, { size, animated, title })               ruleta; devuelve <svg> con .rotor y .angleFor(i)
//   medalEl(tier, { size, animated, title })                  medalla bronce / plata / oro
//   badgeEl(emoji, tier, { size, locked, title })             insignia de logro
// Todas devuelven un <svg> escalable. Las animaciones necesitan /js/art/art.css.
import { el, g, P, C, E, R, f, stroke, root, defs, use, tint, shade, ink, mix, rng, starD, spark, polar } from './core.js';
import { guideEl } from './guias/index.js';
import { icon, hasIcon } from './icons.js';
import { chestEl } from './chest.js';
import { LEAGUES } from '/shared/constants.js';

export { chestEl };

const GOLD = ['#FFF3B0', '#FFD23F', '#F08A00'], GOLD_INK = '#8A5A00';
const FONT = "Fredoka, 'Nunito', system-ui, sans-serif";
/** Coloca un nodo (svg anidado o HTML) dentro de otro SVG en la caja indicada. */
function nest(node, x, y, w, h) {
  if (!node) return null;
  if (node.namespaceURI === 'http://www.w3.org/2000/svg' && node.localName === 'svg') {
    node.setAttribute('x', f(x)); node.setAttribute('y', f(y)); node.setAttribute('width', f(w)); node.setAttribute('height', f(h));
    return node;
  }
  return el('foreignObject', { x: f(x), y: f(y), width: f(w), height: f(h) }, node);
}
const twk = (animated, extra = '') => (animated ? `tga-twinkle ${extra}`.trim() : null);
/** Destello con borde fino para que se vea también sobre fondo claro. */
const glint = (x, y, r, fill = '#FFFFFF', cls = null) => spark(x, y, r, fill, { stroke: '#E0A100', 'stroke-width': 0.8, 'stroke-opacity': 0.55, class: cls });

// ═════════════════════════ Cohete ═════════════════════════
/**
 * Cohete regordete (apunta hacia arriba; gíralo con CSS si lo necesitas en diagonal).
 * @param {{size?:number|string|null, animated?:boolean, title?:string, colors?:[string,string,string], flame?:boolean}} o
 *   colors: [cuerpo, morro y aletas, cristal]. size = ancho; la proporción es 5:6.
 */
export function rocketEl({ size = 200, animated = false, title, colors = ['#FFFFFF', '#FF5D73', '#4CC9F0'], flame = true } = {}) {
  const [cb, cn, cw] = colors;
  const d = defs();
  const s = root('0 0 200 240', { size, title, cls: 'tga-rocket' });
  s.appendChild(d.el);
  const I = ink(cb, 0.5), IN = ink(cn, 0.5);
  const BODY = 'M100 16C128 42 142 82 142 124V158Q142 168 132 168H68Q58 168 58 158V124C58 82 72 42 100 16Z';
  const gBody = d.lin([[0, tint(cb, 0.7)], [0.5, cb], [1, mix(shade(cb, 0.3), '#B9C3E6', 0.5)]], 0, 0, 1, 0);
  const gNose = d.lin([[0, tint(cn, 0.35)], [0.5, cn], [1, shade(cn, 0.3)]], 0, 0, 1, 0);
  const gFin = d.lin([[0, tint(cn, 0.2)], [1, shade(cn, 0.32)]]);
  const clip = d.clip(P(BODY));
  const fin = 'M64 114C36 128 24 158 28 192Q32 198 38 192Q48 174 66 170Z';
  const finId = d.sym(g(null, [P(fin, gFin, stroke(IN, 3.4)), P('M56 128C42 140 36 158 36 176', null, stroke('#FFFFFF', 3, { opacity: 0.4 }))]));
  const fire = flame ? g({ class: animated ? 'tga-thrust' : null }, [
    P('M80 182Q66 214 100 238Q134 214 120 182Q100 190 80 182Z', d.lin([[0, '#FFC93C'], [1, '#FF5D2E']]), stroke('#C2410C', 3)),
    P('M88 185Q80 208 100 224Q120 208 112 185Q100 189 88 185Z', '#FFE66D'),
    P('M94 187Q90 200 100 210Q110 200 106 187Z', '#FFFFFF', { opacity: 0.9 }),
  ]) : null;
  const ship = g({ class: animated ? 'tga-float' : null }, [
    fire,
    use(finId), use(finId, { transform: 'translate(200 0) scale(-1 1)' }),
    P('M74 164H126L120 184Q100 191 80 184Z', d.lin([[0, '#A9B4D6'], [1, '#5A668F']]), stroke('#39406E', 3.2)),
    P(BODY, gBody, stroke(I, 3.6)),
    g({ 'clip-path': clip }, [
      R(40, 0, 120, 68, 0, gNose), P('M56 68H144', null, stroke(IN, 3)),
      R(40, 146, 120, 11, 0, gNose), P('M56 146H144M56 157H144', null, stroke(IN, 2.4)),
      P('M126 30C144 70 142 130 138 170H150V30Z', shade(cb, 0.5), { opacity: 0.12 }),
    ]),
    P('M72 126C72 96 78 72 88 54', null, stroke('#FFFFFF', 5, { opacity: 0.8 })),
    P('M92 40Q95 34 99 30', null, stroke('#FFFFFF', 4, { opacity: 0.65 })),
    // ventanilla con pasajero
    C(100, 106, 23, d.lin([[0, '#EEF2FF'], [1, '#8E9BC0']]), stroke('#39406E', 3.2)),
    C(100, 106, 15.5, d.rad([[0, tint(cw, 0.7)], [0.6, cw], [1, shade(cw, 0.35)]]), stroke(ink(cw, 0.5), 2.6)),
    g({ 'clip-path': d.clip(C(100, 106, 14.2)) }, [
      E(100, 119, 11.5, 11, '#7CF5C4', stroke('#14806F', 1.8)),
      C(95.6, 114.5, 2.3, '#232B63'), C(104.4, 114.5, 2.3, '#232B63'), C(95, 113.8, 0.8, '#FFFFFF'), C(103.8, 113.8, 0.8, '#FFFFFF'),
    ]),
    P('M89.500 100Q92.500 93 100 91.500', null, stroke('#FFFFFF', 3.4, { opacity: 0.9 })),
    P('M100 130C93 140 93 166 100 180C107 166 107 140 100 130Z', gFin, stroke(IN, 3.2)),
  ]);
  s.appendChild(g(null, [
    glint(30, 44, 9, '#FFE66D', twk(animated)), glint(174, 78, 6.5, '#FFFFFF', twk(animated, 'tga-d2')), glint(164, 26, 4.5, '#FFE66D', twk(animated, 'tga-d4')),
    C(24, 96, 2.6, '#9BE7FF'), C(182, 132, 2.2, '#FFD6F0'),
    ship,
  ]));
  return s;
}

// ═════════════════════════ Ovni ═════════════════════════
/**
 * Platillo volante simpático con un pasajero menta bajo la cúpula.
 * @param {{size?:number|string|null, animated?:boolean, title?:string, color?:string, beam?:boolean}} o   proporción 11:10.
 */
export function ufoEl({ size = 200, animated = false, title, color = '#8B5CF6', beam = true } = {}) {
  const c = color, I = ink(c, 0.5);
  const d = defs();
  const s = root('0 0 220 200', { size, title, cls: 'tga-ufo' });
  s.appendChild(d.el);
  const gDisc = d.lin([[0, tint(c, 0.45)], [0.5, c], [1, shade(c, 0.34)]]);
  const lights = [];
  const LC = ['#FFE66D', '#7CF5C4', '#FF8FB1'];
  for (let i = -3; i <= 3; i++) {
    const x = 110 + i * 26, y = 99 + Math.sqrt(1 - (i * 26 / 96) ** 2) * 13;
    lights.push(C(x, y, i === 0 ? 6 : 5.4, LC[(i + 3) % 3], { ...stroke(I, 1.8), class: animated ? `tga-bulb${i % 2 ? ' tga-bulb--b' : ''}` : null }));
    lights.push(C(x - 1.6, y - 1.8, 1.6, '#FFFFFF', { opacity: 0.85 }));
  }
  const ship = g({ class: animated ? 'tga-float' : null }, [
    E(110, 112, 46, 13, shade(c, 0.45), stroke(I, 3)),
    E(110, 117, 22, 5.5, '#FFE66D', stroke('#C98A00', 1.8)),
    E(110, 98, 96, 25, gDisc, stroke(I, 3.6)),
    P('M24 92Q62 76 110 76', null, stroke('#FFFFFF', 3.4, { opacity: 0.5 })),
    lights,
    // cúpula y pasajero
    P('M68 84C68 34 152 34 152 84Z', d.lin([[0, '#E8FBFF'], [1, '#8EDCF5']]), { opacity: 0.55 }),
    g({ 'clip-path': d.clip(P('M70 84C70 37 150 37 150 84Z')) }, [
      P('M108 56Q106 44 114 40', null, stroke('#14806F', 3.6)), C(115, 39, 3.6, '#FFE66D', stroke('#C98A00', 1.4)),
      E(110, 76, 19, 20, d.rad([[0, '#E6FFF5'], [0.45, '#7CF5C4'], [1, '#2EC4A6']]), stroke('#14806F', 2.4)),
      E(103, 71, 4, 5, '#232B63'), E(117, 71, 4, 5, '#232B63'), C(101.800, 69.200, 1.5, '#FFFFFF'), C(115.800, 69.200, 1.5, '#FFFFFF'),
      P('M106 79Q110 82.500 114 79', null, stroke('#14806F', 1.8)),
      E(97.500, 77.500, 3, 2, '#FF8FB1', { opacity: 0.6 }), E(122.500, 77.500, 3, 2, '#FF8FB1', { opacity: 0.6 }),
    ]),
    P('M68 84C68 34 152 34 152 84', null, stroke('#2B7FA8', 3.2)),
    P('M80 66Q86 48 104 43', null, stroke('#FFFFFF', 4.2, { opacity: 0.85 })),
    E(110, 84, 45, 9.5, d.lin([[0, tint(c, 0.7)], [1, tint(c, 0.25)]]), stroke(I, 3)),
    P('M72 82Q110 74 148 82', null, stroke('#FFFFFF', 2.4, { opacity: 0.6 })),
  ]);
  s.appendChild(g(null, [
    beam ? g({ class: animated ? 'tga-pulse-soft' : null }, [
      P('M84 112L44 192H176L136 112Z', d.lin([[0, '#C9FFF0', 0.85], [1, '#7CF5C4', 0.06]])),
      E(110, 191, 64, 6.5, '#9BFFE0', { opacity: 0.45 }),
    ]) : null,
    glint(26, 40, 7.5, '#FFE66D', twk(animated)), glint(196, 54, 6, '#FFFFFF', twk(animated, 'tga-d3')), C(182, 24, 2.4, '#9BE7FF'), C(40, 150, 2.2, '#FFD6F0'),
    ship,
  ]));
  return s;
}

// ═════════════════════════ Metales (podio, medallas, insignias) ═════════════════════════
const TIER = {
  bronce: { c: '#E7985E', hi: '#FFD9B5', lo: '#AD5B2C', ribbon: '#2EC4A6' },
  plata: { c: '#CBD5EA', hi: '#FFFFFF', lo: '#8491B8', ribbon: '#4C8DFF' },
  oro: { c: '#FFD23F', hi: '#FFF6C2', lo: '#F08A00', ribbon: '#FF5D73' },
};
const TIER_ALIAS = { bronze: 'bronce', silver: 'plata', gold: 'oro', 1: 'oro', 2: 'plata', 3: 'bronce', first: 'oro', second: 'plata', third: 'bronce' };
const tierOf = (t) => (TIER[t] ? t : TIER_ALIAS[t] ?? null);
const DIGIT = {
  1: 'M-6 -10L3 -17V17M-7 17H13',
  2: 'M-10 -9Q-9 -18 1 -18Q11 -18 11 -9Q11 -3 -10 17H12',
  3: 'M-10 -13Q-5 -18 1 -18Q10 -18 10 -10Q10 -2 0 -1Q11 0 11 9Q11 18 0 18Q-7 18 -11 13',
};
const CROWN = 'M-17 12L-21 -9L-8.500 1L0 -14L8.500 1L21 -9L17 12Z';

// ═════════════════════════ Podio ═════════════════════════
/**
 * Podio de 3 puestos. first/second/third: nodos (p. ej. avatarEl(id, { size: null })) o nada (hueco punteado).
 * @param {{first?:Node, second?:Node, third?:Node, size?:number|string|null, animated?:boolean, title?:string}} o   size = ancho (proporción 360:296).
 */
export function podiumEl({ first = null, second = null, third = null, size = 360, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 360 296', { size, title, cls: 'tga-podium' });
  s.appendChild(d.el);
  const BOT = 282;
  const block = (cx, top, tier, n, sc) => {
    const T = TIER[tier], I = ink(T.lo, 0.55), x = cx - 52, w = 104;
    return g(null, [
      P(`M${x} ${top + 10}H${x + w}V${BOT - 12}Q${x + w} ${BOT} ${x + w - 12} ${BOT}H${x + 12}Q${x} ${BOT} ${x} ${BOT - 12}Z`, d.lin([[0, T.c], [1, T.lo]]), stroke(I, 3.4)),
      P(`M${x + w - 16} ${top + 22}V${BOT - 4}H${x + w - 6}Q${x + w - 2} ${BOT - 6} ${x + w - 2} ${BOT - 12}V${top + 22}Z`, T.lo, { opacity: 0.35 }),
      P(`M${x + 11} ${top + 34}V${BOT - 16}`, null, stroke('#FFFFFF', 5, { opacity: 0.35 })),
      R(x - 6, top, w + 12, 21, 10.5, d.lin([[0, T.hi], [1, T.c]]), stroke(I, 3.4)),
      P(`M${x + 6} ${top + 7}H${x + w - 16}`, null, stroke('#FFFFFF', 3, { opacity: 0.8 })),
      g({ transform: `translate(${cx} ${f((top + 24 + BOT) / 2)}) scale(${sc})` }, [P(DIGIT[n], null, stroke(I, 9.5)), P(DIGIT[n], null, stroke('#FFFFFF', 5.2))]),
    ]);
  };
  const seat = (node, cx, top, sz, tier) => {
    const y = top - sz + 3;
    if (node) return nest(node, cx - sz / 2, y, sz, sz);
    const T = TIER[tier], r = sz * 0.36;
    return g(null, [
      C(cx, y + sz / 2 + 4, r, T.c, { 'fill-opacity': 0.16, ...stroke(T.c, 3, { 'stroke-dasharray': '2 9' }) }),
      g({ transform: `translate(${cx} ${f(y + sz / 2 + 4)})` }, [P('M-6 -7Q-6 -14 0 -14Q7 -14 7 -8Q7 -3 0 0V3M0 10V10.500', null, stroke(T.c, 4.6, { opacity: 0.85 }))]),
    ]);
  };
  const crown = g({ transform: 'translate(180 20)' }, [g({ class: animated ? 'tga-wob' : null }, [
    P(CROWN, d.lin(GOLD), stroke(GOLD_INK, 2.8)), P('M-15 6H15', null, stroke('#FFF8D6', 2, { opacity: 0.8 })),
    C(0, 3, 3, '#FF5D73', stroke('#9E1B3A', 1.2)), C(-21, -9, 2.6, '#FFF3B0', stroke(GOLD_INK, 1.4)), C(21, -9, 2.6, '#FFF3B0', stroke(GOLD_INK, 1.4)), C(0, -14, 2.8, '#FFF3B0', stroke(GOLD_INK, 1.4)),
  ])]);
  const conf = [];
  const r = rng('podio');
  const CC = ['#FF5D73', '#4CC9F0', '#7CF5C4', '#FFD23F', '#B79CFF', '#FF9ECD'];
  for (let i = 0; i < 14; i++) {
    const x = r.r(14, 346), y = r.r(18, 150), col = CC[i % CC.length];
    if (Math.abs(x - 180) < 56 || (Math.abs(x - 76) < 50 && y > 70) || (Math.abs(x - 284) < 50 && y > 100)) continue;
    conf.push(i % 3 ? R(x - 4, y - 2.2, 8, 4.4, 1.4, col, { transform: `rotate(${f(r.r(-50, 50))} ${f(x)} ${f(y)})` }) : C(x, y, 3.2, col));
  }
  s.appendChild(g(null, [
    E(180, BOT + 3, 172, 9, '#0B1030', { opacity: 0.22 }),
    conf,
    glint(116, 52, 8, '#FFE66D', twk(animated)), glint(248, 66, 6.5, '#FFFFFF', twk(animated, 'tga-d2')), glint(22, 128, 5.5, '#FFE66D', twk(animated, 'tga-d4')), glint(338, 156, 6, '#FFFFFF', twk(animated, 'tga-d3')),
    block(76, 172, 'plata', 2, 1.55), block(284, 200, 'bronce', 3, 1.3), block(180, 132, 'oro', 1, 1.9),
    seat(second, 76, 172, 86, 'plata'), seat(third, 284, 200, 86, 'bronce'), seat(first, 180, 132, 94, 'oro'),
    first ? crown : null,
  ]));
  return s;
}

// ═════════════════════════ Estados vacíos ═════════════════════════
export const EMPTY_KINDS = ['amigos', 'misiones', 'conexion', 'resultados', 'coleccion', 'ranking', 'error', 'generico'];
const EMPTY_ALIAS = {
  'sin-amigos': 'amigos', friends: 'amigos', 'sin-misiones': 'misiones', missions: 'misiones', 'sin-conexion': 'conexion', offline: 'conexion',
  'sin-resultados': 'resultados', search: 'resultados', buscar: 'resultados', busqueda: 'resultados', inventario: 'coleccion', collection: 'coleccion', tienda: 'coleccion',
  clasificacion: 'ranking', leaderboard: 'ranking', fallo: 'error', vacio: 'generico', empty: 'generico',
};
const EMPTY = {
  amigos: { mood: 'wave' }, misiones: { mood: 'happy', icon: 'misiones' }, conexion: { mood: 'sad-soft', icon: 'sin-conexion' }, resultados: { mood: 'think', icon: 'buscar' },
  coleccion: { mood: 'point', icon: 'mochila' }, ranking: { mood: 'cheer', icon: 'ranking' }, error: { mood: 'surprised' }, generico: { mood: 'idle', icon: 'planeta' },
};
const QMARK = 'M-5 -7Q-5 -14 0.500 -14Q7 -14 7 -8Q7 -3.500 0.500 -1V2M0.500 9V9.500';
/**
 * Ilustración para pantallas sin contenido: el guía elegido (o `guide`) en una ventana al espacio con un objeto alusivo. Si algo va mal
 * ('conexion', 'error'), siempre Lumi.
 * @param {string} kind  uno de EMPTY_KINDS ('amigos', 'misiones', 'conexion', 'resultados', 'coleccion', 'ranking', 'error', 'generico') o alias.
 * @param {{size?:number|string|null, animated?:boolean, title?:string}} o   size = ancho (proporción 13:10).
 */
export function emptyStateEl(kind = 'generico', { size = 220, animated = false, title, guide } = {}) {
  const k = EMPTY[kind] ? kind : EMPTY_ALIAS[kind] ?? 'generico';
  const K = EMPTY[k];
  const d = defs();
  const s = root('0 0 260 200', { size, title, cls: `tga-empty tga-empty--${k}` });
  s.appendChild(d.el);
  const BLOB = 'M30 102C28 52 76 18 138 20C198 22 236 56 234 106C232 154 190 182 130 182C72 182 32 152 30 102Z';
  const r = rng(`vacio-${k}`);
  const stars = [];
  for (let i = 0; i < 16; i++) { const x = r.r(40, 226), y = r.r(28, 130); stars.push(i % 4 === 0 ? spark(x, y, r.r(3, 5.5), i % 8 ? '#FFFFFF' : '#FFE66D', { opacity: 0.9 }) : C(x, y, r.r(0.8, 1.7), '#FFFFFF', { opacity: f(r.r(0.5, 0.95)) })); }
  const float = (kids, extra = '') => g({ class: animated ? `tga-float ${extra}`.trim() : null }, kids);
  const halo = (x, y, rr, col = '#FFFFFF', op = 0.3) => C(x, y, rr, d.rad([[0, col, op], [1, col, 0]], 0.5, 0.5, 0.5));
  let prop;
  if (K.icon) {
    const extras = {
      misiones: [glint(226, 76, 6, '#FFE66D', twk(animated)), glint(170, 60, 4.5, '#FFFFFF', twk(animated, 'tga-d2'))],
      conexion: [C(150, 70, 2.6, '#FFFFFF', { opacity: 0.9 }), C(160, 62, 2.2, '#FFFFFF', { opacity: 0.6 }), C(169, 56, 1.8, '#FFFFFF', { opacity: 0.35 })],
      resultados: [g({ transform: 'translate(226 66) rotate(12)' }, [P(QMARK, null, stroke('#3A2F8F', 7)), P(QMARK, null, stroke('#FFE66D', 3.6))]), g({ transform: 'translate(170 62) rotate(-14) scale(0.7)' }, [P(QMARK, null, stroke('#3A2F8F', 7)), P(QMARK, null, stroke('#9BE7FF', 3.6))])],
      coleccion: [glint(228, 80, 6, '#FFE66D', twk(animated)), glint(172, 66, 4.5, '#FFFFFF', twk(animated, 'tga-d3')), glint(222, 136, 4, '#9BE7FF', twk(animated, 'tga-d5'))],
      ranking: [glint(196, 52, 6.5, '#FFE66D', twk(animated)), glint(232, 96, 4.5, '#FFFFFF', twk(animated, 'tga-d2'))],
      generico: [glint(230, 84, 5, '#FFE66D', twk(animated)), glint(170, 70, 4, '#FFFFFF', twk(animated, 'tga-d3'))],
    }[k];
    prop = [halo(198, 106, 46), float([nest(icon(K.icon, { size: null }), 166, 74, 64, 64)], 'tga-d2'), extras];
  } else if (k === 'amigos') {
    const ghost = (x, y, rr, col) => g(null, [
      C(x, y, rr, col, { 'fill-opacity': 0.2, ...stroke(col, 3, { 'stroke-dasharray': '1.500 7.500' }) }),
      C(x, y - rr * 0.22, rr * 0.3, col, { opacity: 0.85 }), P(`M${f(x - rr * 0.52)} ${f(y + rr * 0.56)}C${f(x - rr * 0.52)} ${f(y + rr * 0.06)} ${f(x + rr * 0.52)} ${f(y + rr * 0.06)} ${f(x + rr * 0.52)} ${f(y + rr * 0.56)}Z`, col, { opacity: 0.85 }),
    ]);
    prop = [halo(198, 104, 48), float([ghost(186, 94, 22, '#FFFFFF'), ghost(218, 128, 16, '#9BE7FF'),
      C(206, 74, 11, '#3DDC84', stroke('#0E7A43', 2.6)), P('M206 68.500V79.500M200.500 74H211.500', null, stroke('#FFFFFF', 3.2))], 'tga-d2')];
  } else { // error: platillo averiado
    const u = ufoEl({ size: null, beam: false, color: '#8B5CF6' });
    u.setAttribute('viewBox', '14 26 192 110');
    prop = [
      g({ transform: 'rotate(16 200 122)' }, [nest(u, 158, 96, 86, 49)]),
      g({ class: animated ? 'tga-puff' : null }, [C(222, 86, 8, '#E4E7F7', { opacity: 0.9 }), C(231, 76, 6, '#E4E7F7', { opacity: 0.75 }), C(226, 66, 4, '#E4E7F7', { opacity: 0.55 })]),
      P('M182 80L188 88L180 92L187 100', null, stroke('#FFE66D', 3.2)),
    ];
  }
  s.appendChild(g(null, [
    P(BLOB, d.lin([[0, '#5546D8'], [0.6, '#2F27A0'], [1, '#1B1F6B']], 0.2, 0, 0.8, 1)),
    g({ 'clip-path': d.clip(P(BLOB)) }, [
      E(176, 44, 90, 50, '#4CC9F0', { opacity: 0.1 }),
      stars,
      // planeta lejano
      g({ opacity: 0.9 }, [E(70, 52, 20, 5.5, null, stroke('#FFC8DD', 2.4, { transform: 'rotate(-18 70 52)' })), C(70, 52, 11, d.rad([[0, '#FFD6A5'], [1, '#FF8FA3']]))]),
      // suelo lunar
      E(130, 222, 170, 70, d.lin([[0, '#D5CCFF'], [0.5, '#A79BF2'], [1, '#7C6FE0']]), stroke('#5A4CC4', 3)),
      g({ fill: '#8F82E8', stroke: '#6F61D6', 'stroke-width': 1.6 }, [E(64, 168, 12, 3.6), E(216, 164, 9, 2.8), E(150, 176, 7, 2.2)]),
      P('M40 166Q130 144 220 166', null, stroke('#FFFFFF', 2.4, { opacity: 0.35 })),
    ]),
    P(BLOB, null, stroke('#8E7FF5', 3.4)),
    prop,
    nest(guideEl({ guide: k === 'conexion' || k === 'error' ? 'lumi' : guide, size: null, mood: K.mood, animated }), 32, 30, 130, 141),
  ]));
  return s;
}

// ═════════════════════════ Trofeos de liga ═════════════════════════
/**
 * Trofeo de liga: la copa gana adornos según el rango (bronce → leyenda).
 * @param {string|{id:string}} leagueId  id de LEAGUES ('bronce', 'plata', 'oro', 'platino', 'diamante', 'leyenda') o su definición.
 * @param {{size?:number|string|null, animated?:boolean, title?:string}} o   size = ancho (proporción 10:11).
 */
export function trophyEl(leagueId = 'bronce', { size = 160, animated = false, title } = {}) {
  const t = Math.max(0, LEAGUES.findIndex((l) => l.id === (leagueId?.id ?? leagueId)));
  const L = LEAGUES[t];
  const c = t === 0 ? '#E08A45' : L.color, I = ink(c, 0.5);
  const d = defs();
  const s = root('0 0 200 220', { size, title, cls: `tga-trophy tga-trophy--${L.id}` });
  s.appendChild(d.el);
  const gCup = t === 5
    ? d.lin([[0, '#FFE66D'], [0.4, '#FF9EC4'], [0.75, c], [1, '#8B5CF6']], 0, 0, 1, 1)
    : d.lin([[0, tint(c, 0.6)], [0.42, c], [1, shade(c, 0.36)]], 0, 0, 1, 0.5);
  const gRim = d.lin([[0, tint(c, 0.85)], [1, tint(c, 0.25)]]);
  const CUP = 'M56 52H144V80C144 114 126 136 100 136C74 136 56 114 56 80Z';
  const handle = 'M60 62C28 56 26 100 66 106';
  const hId = d.sym(g(null, [P(handle, null, stroke(I, 14.5)), P(handle, null, stroke(gCup, 8)), P('M52 66C40 68 38 84 48 94', null, stroke('#FFFFFF', 2.6, { opacity: 0.55 }))]));
  const mirror = { transform: 'translate(200 0) scale(-1 1)' };
  const back = [], front = [], top = [];
  // rayos (leyenda) y halo (platino en adelante)
  if (t >= 3) back.push(C(100, 92, 96, d.rad([[0, tint(c, 0.3), 0.55], [0.6, c, 0.18], [1, c, 0]], 0.5, 0.5, 0.5), { class: animated ? 'tga-pulse-soft' : null }));
  if (t === 5) {
    let rays = '';
    for (let i = 0; i < 12; i++) { const [x1, y1] = polar(0, 0, 98, i * 30 - 7), [x2, y2] = polar(0, 0, 98, i * 30 + 7); rays += `M0 0L${x1} ${y1}L${x2} ${y2}Z`; }
    back.push(g({ transform: 'translate(100 92)', opacity: 0.5 }, [P(rays, d.rad([[0, '#FFF3B0', 0.95], [1, '#FFE66D', 0]], 0, 0, 98, true), { class: animated ? 'tga-spin-o' : null })]));
  }
  // alas (platino, diamante, leyenda)
  if (t >= 3) {
    const wing = 'M56 96C34 92 14 76 6 52C16 60 26 62 34 60C26 52 22 42 22 32C32 46 46 52 58 54Z';
    const wId = d.sym(g(null, [P(wing, d.lin([[0, '#FFFFFF'], [1, tint(c, 0.45)]]), stroke(I, 3)), P('M50 84C38 80 26 70 18 58M52 70C44 66 36 58 30 48', null, stroke(tint(c, 0.1), 2.2, { opacity: 0.7 }))]));
    back.push(use(wId), use(wId, mirror));
  }
  // laurel (oro)
  if (t === 2) {
    const leaves = [];
    for (let i = 0; i < 6; i++) {
      const a = 122 + i * 17, [x, y] = polar(100, 98, 78, a);
      leaves.push(E(x, y, 10.5, 5, i % 2 ? '#4CCB7F' : '#6FE39A', { ...stroke('#1E7A47', 2), transform: `rotate(${a + 62} ${x} ${y})` }));
    }
    const lId = d.sym(g(null, [P('M70 172Q20 150 24 78', null, stroke('#1E7A47', 3)), leaves]));
    back.push(use(lId), use(lId, mirror));
  }
  // emblema de la copa
  const emblem = t === 4
    ? g(null, [P('M84 80L92 70H108L116 80L100 104Z', tint(c, 0.75), stroke(I, 2.6)), P('M84 80H116M92 70L100 80L108 70M100 80V104', null, stroke(I, 1.6, { opacity: 0.7 })), P('M88 79L93 72.500', null, stroke('#FFFFFF', 2.2))])
    : g(null, [P(starD(100, 88, t === 0 ? 14 : 17, t === 0 ? 7 : 8.5), t === 5 ? '#FFFFFF' : tint(c, 0.8), stroke(I, 2.6)), C(95.500, 84, 2.2, '#FFFFFF', { opacity: 0.9 })]);
  if (t >= 1) front.push(P('M57 64H143', null, stroke(tint(c, 0.75), 3, { opacity: 0.7 })));
  // remate
  if (t === 4) top.push(g({ class: animated ? 'tga-gem-shine' : null }, [
    P('M80 22L90 8H110L120 22L100 44Z', d.lin([[0, '#FFFFFF'], [0.5, tint(c, 0.4)], [1, c]], 0, 0, 1, 1), stroke(I, 2.8)),
    P('M80 22H120M90 8L100 22L110 8M100 22V44', null, stroke(I, 1.8, { opacity: 0.6 })), P('M85 21L91.500 11.500', null, stroke('#FFFFFF', 2.6)),
  ]));
  if (t === 5) top.push(g({ transform: 'translate(100 26) scale(1.25)' }, [g({ class: animated ? 'tga-wob' : null }, [
    P(CROWN, d.lin(GOLD), stroke(GOLD_INK, 2.4)), P('M-15 6H15', null, stroke('#FFF8D6', 1.8, { opacity: 0.8 })),
    C(0, 3, 3, '#4CC9F0', stroke('#1B6E91', 1.1)), C(-21, -9, 2.5, '#FFF3B0', stroke(GOLD_INK, 1.2)), C(21, -9, 2.5, '#FFF3B0', stroke(GOLD_INK, 1.2)), C(0, -14, 2.7, '#FFF3B0', stroke(GOLD_INK, 1.2)),
  ])]));
  // gemas en la peana (platino en adelante)
  const gems = t >= 3 ? [72, 128].map((x) => P(`M${x} 178L${x + 6} 185L${x} 192L${x - 6} 185Z`, tint(c, 0.4), stroke(I, 1.8))) : null;
  const sparks = [[168, 44, 8], [30, 62, 6], [176, 122, 5], [22, 128, 4.5], [150, 18, 4.5]].slice(0, Math.min(5, t + (t ? 1 : 0)))
    .map(([x, y, rr], i) => glint(x, y, rr, i % 2 ? '#FFE66D' : '#FFFFFF', twk(animated, `tga-d${i + 1}`)));
  s.appendChild(g(null, [
    E(100, 208, 62, 7, '#0B1030', { opacity: 0.2 }),
    back,
    use(hId), use(hId, mirror),
    // pie y peana
    P('M90 132H110L114 156H86Z', gCup, stroke(I, 3)), E(100, 140, 14, 5, gRim, stroke(I, 2.4)),
    R(64, 152, 72, 15, 7.5, gCup, stroke(I, 3)), P('M72 157H110', null, stroke('#FFFFFF', 2.2, { opacity: 0.6 })),
    P('M50 174Q50 166 58 166H142Q150 166 150 174V196Q150 204 142 204H58Q50 204 50 196Z', d.lin([[0, '#6470E0'], [1, '#2E3288']]), stroke('#1B1F5E', 3.2)),
    P('M58 172H128', null, stroke('#FFFFFF', 2.2, { opacity: 0.35 })),
    R(82, 176, 36, 18, 6, gRim, stroke(I, 2.2)), P(starD(100, 185, 5.5, 2.7), I, { opacity: 0.75 }),
    gems,
    // copa
    P(CUP, gCup, stroke(I, 3.6)),
    g({ 'clip-path': d.clip(P(CUP)) }, [P('M120 40C140 70 132 120 108 140H150V40Z', shade(c, 0.5), { opacity: 0.16 }), front]),
    P('M68 66V84C68 102 75 114 84 122', null, stroke('#FFFFFF', 5.5, { opacity: 0.6 })),
    emblem,
    E(100, 52, 44, 9.5, gRim, stroke(I, 3.2)), E(100, 52.500, 35, 5.5, shade(c, 0.5), { opacity: 0.55 }),
    top,
    sparks,
  ]));
  return s;
}

// ═════════════════════════ Ruleta ═════════════════════════
const WHEEL_COLORS = ['#FF5D73', '#FFB703', '#3DDC97', '#4CC9F0', '#8B5CF6', '#FF8FB1', '#7ED957', '#5E8BFF'];
/**
 * Ruleta dibujada a partir de datos. NO gira sola: rota tú `wheel.rotor` (p. ej. rotor.style.transform = 'rotate(1845deg)' con una transición).
 * En reposo el sector 0 queda centrado bajo el puntero (arriba) y los demás siguen en sentido horario. `wheel.angleFor(i)` da los grados (módulo 360)
 * que dejan el centro del sector i bajo el puntero.
 * @param {Array<{label?:string, icon?:string, color?:string}>} sectors  normalmente 8. icon: nombre de icon() ('moneda', 'gema', 'cofre-oro'…) o un emoji.
 * @param {{size?:number|string|null, animated?:boolean, title?:string}} o   size = ancho (proporción 400:430). animated: bombillas parpadeantes.
 * @returns {SVGSVGElement & { rotor: SVGGElement, angleFor(index:number): number, sectorCount: number }}
 */
export function wheelEl(sectors = [], { size = 320, animated = false, title } = {}) {
  const list = sectors.length ? sectors : Array.from({ length: 8 }, () => ({}));
  const n = list.length, step = 360 / n, RAD = 164;
  const d = defs();
  const s = root('0 0 400 430', { size, title, cls: 'tga-wheel' });
  s.appendChild(d.el);
  const wedges = [], marks = [];
  list.forEach((sec, i) => {
    const a0 = -90 - step / 2 + i * step, col = sec.color ?? WHEEL_COLORS[i % WHEEL_COLORS.length];
    const [x0, y0] = polar(0, 0, RAD, a0), [x1, y1] = polar(0, 0, RAD, a0 + step);
    wedges.push(P(`M0 0L${x0} ${y0}A${RAD} ${RAD} 0 0 1 ${x1} ${y1}Z`, i % 2 ? col : mix(col, '#FFFFFF', 0.06), stroke(ink(col, 0.62), 2.4)));
    const label = sec.label != null ? String(sec.label) : '';
    const fs = label.length <= 3 ? 34 : label.length <= 5 ? 27 : label.length <= 7 ? 21 : 17;
    const kids = [];
    if (label) kids.push(el('text', { x: 0, y: -112 + fs * 0.36, 'text-anchor': 'middle', 'font-family': FONT, 'font-weight': 700, 'font-size': fs, fill: '#FFFFFF', stroke: ink(col, 0.5), 'stroke-width': 5.5, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }, label));
    if (sec.icon) {
      if (hasIcon(sec.icon)) kids.push(nest(icon(sec.icon, { size: null }), -21, -90, 42, 42));
      else kids.push(el('text', { x: 0, y: -57, 'text-anchor': 'middle', 'font-size': 34 }, sec.icon));
    }
    marks.push(g({ transform: `rotate(${f(a0 + step / 2 + 90)})` }, kids));
  });
  const rotor = g({ class: 'tga-wheel-rotor' }, [
    wedges,
    C(0, 0, RAD, d.rad([[0, '#FFFFFF', 0.28], [0.55, '#FFFFFF', 0], [1, '#1B1F5E', 0.22]], 0, 0, RAD, true)),
    marks,
  ]);
  const bulbs = [];
  for (let i = 0; i < 16; i++) {
    const [x, y] = polar(200, 222, 177.500, i * 22.5 - 90 + 11.25);
    bulbs.push(C(x, y, 6, i % 2 ? '#FFFFFF' : '#FFF3B0', { ...stroke('#B36B00', 1.6), class: animated ? `tga-bulb${i % 2 ? ' tga-bulb--b' : ''}` : null }));
  }
  s.appendChild(g(null, [
    C(200, 230, 190, '#0B1030', { opacity: 0.22 }),
    C(200, 222, 190, d.lin([[0, '#FFE66D'], [0.5, '#FFB703'], [1, '#E67700']], 0.2, 0, 0.8, 1), stroke(GOLD_INK, 4)),
    P('M52 150A164 164 0 0 1 150 50', null, stroke('#FFFFFF', 5, { opacity: 0.55, transform: 'translate(-9 -9)' })),
    C(200, 222, 166, '#2B2F7A', stroke(GOLD_INK, 3)),
    g({ transform: 'translate(200 222)' }, [rotor]),
    bulbs,
    // buje
    C(200, 222, 31, d.lin(GOLD, 0.2, 0, 0.8, 1), stroke(GOLD_INK, 3.6)), C(200, 222, 21, d.lin([[0, '#FFF8D6'], [1, '#FFC93C']]), stroke('#B36B00', 2)),
    P(starD(200, 222, 13, 6.2), '#FFFFFF', stroke('#B36B00', 1.8)), P('M180 210A24 24 0 0 1 196 198', null, stroke('#FFFFFF', 3, { opacity: 0.75 })),
    // puntero
    P('M200 80C190 58 172 48 172 28A28 28 0 0 1 228 28C228 48 210 58 200 80Z', d.lin([[0, '#FF8FA3'], [1, '#E5265A']]), stroke('#8E0F37', 3.6)),
    C(200, 28, 11, '#FFFFFF', stroke('#8E0F37', 2.4)), P('M181 24A20 20 0 0 1 192 10', null, stroke('#FFFFFF', 3.2, { opacity: 0.8 })),
  ]));
  s.rotor = rotor;
  s.sectorCount = n;
  s.angleFor = (i) => (360 - (i * step) % 360) % 360;
  return s;
}

// ═════════════════════════ Medallas ═════════════════════════
/**
 * Medalla con cinta. tier: 'bronce' | 'plata' | 'oro' (alias: bronze/silver/gold, 3/2/1).
 * @param {{size?:number|string|null, animated?:boolean, title?:string}} o   size = ancho (proporción 4:5).
 */
export function medalEl(tier = 'oro', { size = 96, animated = false, title } = {}) {
  const tk = tierOf(tier) ?? 'oro', T = TIER[tk], I = ink(T.lo, 0.55), rb = T.ribbon, IR = ink(rb, 0.5);
  const d = defs();
  const s = root('0 0 120 150', { size, title, cls: `tga-medal tga-medal--${tk}` });
  s.appendChild(d.el);
  const n = { oro: 1, plata: 2, bronce: 3 }[tk];
  s.appendChild(g(null, [
    // cinta en V
    P('M22 4H50L69 62L46 73Z', shade(rb, 0.22), stroke(IR, 3)), P('M33 4H40L58.500 66L52 69.500Z', '#FFFFFF', { opacity: 0.55 }),
    P('M98 4H70L51 62L74 73Z', d.lin([[0, tint(rb, 0.3)], [1, rb]]), stroke(IR, 3)), P('M87 4H80L61.500 66L68 69.500Z', '#FFFFFF', { opacity: 0.75 }),
    R(51, 58, 18, 13, 5, d.lin(GOLD), stroke(GOLD_INK, 2.6)),
    // disco
    g({ class: animated ? 'tga-medal-swing' : null }, [
      C(60, 104, 40, d.lin([[0, T.hi], [0.45, T.c], [1, T.lo]], 0.15, 0, 0.85, 1), stroke(I, 3.6)),
      C(60, 104, 30.500, d.lin([[0, T.lo], [0.6, T.c], [1, T.hi]], 0.15, 0, 0.85, 1), stroke(mix(T.lo, I, 0.4), 2.2)),
      C(60, 104, 26.500, d.rad([[0, T.hi], [0.7, T.c], [1, mix(T.c, T.lo, 0.5)]], 0.36, 0.3, 0.8)),
      g({ transform: 'translate(60 104) scale(1.02)' }, [P(DIGIT[n], null, stroke(I, 8.5)), P(DIGIT[n], null, stroke('#FFFFFF', 4.4))]),
      P('M29 92A33 33 0 0 1 48 73', null, stroke('#FFFFFF', 4, { opacity: 0.8 })), C(86, 126, 2.6, '#FFFFFF', { opacity: 0.6 }),
    ]),
    tk === 'oro' ? [glint(104, 72, 7, '#FFFFFF', twk(animated)), glint(14, 118, 5, '#FFE66D', twk(animated, 'tga-d3'))] : tk === 'plata' ? glint(104, 74, 6, '#FFFFFF', twk(animated)) : null,
  ]));
  return s;
}

// ═════════════════════════ Insignias de logro ═════════════════════════
const hexD = (cx, cy, r) => { let p = ''; for (let i = 0; i < 6; i++) { const [x, y] = polar(cx, cy, r, i * 60 - 90); p += `${i ? 'L' : 'M'}${x} ${y}`; } return `${p}Z`; };
/**
 * Insignia de logro: hexágono redondeado con el emoji (o un icono de icon()) en el centro.
 * @param {string} emoji  emoji del logro, o nombre de icono ('fuego', 'trofeo'…).
 * @param {'bronce'|'plata'|'oro'|null} tier  metal del borde y nº de estrellas (1, 2, 3); null = insignia sin nivel (violeta).
 * @param {{size?:number|string|null, locked?:boolean, animated?:boolean, title?:string}} o   size = ancho (proporción 12:13). locked: gris con candado.
 */
export function badgeEl(emoji = '⭐', tier = null, { size = 96, locked = false, animated = false, title } = {}) {
  const tk = tierOf(tier);
  const T = locked ? { c: '#A7B0CF', hi: '#DCE2F3', lo: '#6E789F' } : tk ? TIER[tk] : { c: '#9D8CFF', hi: '#DCD4FF', lo: '#5B46D6' };
  const I = ink(T.lo, 0.55);
  const d = defs();
  const s = root('0 0 120 130', { size, title, cls: `tga-badge${locked ? ' tga-badge--locked' : ''}` });
  s.appendChild(d.el);
  const inner = locked ? ['#5B6390', '#353C68'] : tk === 'oro' ? ['#7C5CFF', '#3A2A9E'] : tk === 'plata' ? ['#3F8CFF', '#1F3F9E'] : tk === 'bronce' ? ['#1FB89A', '#0F6B66'] : ['#6C5CE7', '#342A8F'];
  const round = { 'stroke-linejoin': 'round' };
  let mark;
  if (hasIcon(emoji)) mark = g({ opacity: locked ? 0.4 : null }, [nest(icon(emoji, { size: null, mono: locked, color: locked ? '#FFFFFF' : undefined }), 37, 33, 46, 46)]);
  else {
    let flt = null;
    if (locked) { const id = `${d.sym(el('filter', null, [el('feColorMatrix', { type: 'saturate', values: '0' })]))}`; flt = `url(#${id})`; }
    mark = el('text', { x: 60, y: 57, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 40, filter: flt, opacity: locked ? 0.4 : null }, emoji);
  }
  if (locked) s.style.color = '#DCE2F3';
  const stars = tk && !locked ? { bronce: 1, plata: 2, oro: 3 }[tk] : 0;
  const ribbon = stars ? g(null, [
    P('M22 96L14 118L27 113L33 122L42 100Z', shade(T.lo, 0.1), stroke(I, 2.6)), P('M98 96L106 118L93 113L87 122L78 100Z', shade(T.lo, 0.1), stroke(I, 2.6)),
    P('M24 92Q60 104 96 92L98 108Q60 121 22 108Z', d.lin([[0, T.hi], [1, T.c]]), stroke(I, 2.8)),
    Array.from({ length: stars }, (_, i) => P(starD(60 + (i - (stars - 1) / 2) * 15, 105.500 - Math.abs(i - (stars - 1) / 2) * 1.6, 6, 2.9), '#FFFFFF', stroke(I, 1.5))),
  ]) : null;
  s.appendChild(g(null, [
    E(60, 122, 34, 4.5, '#0B1030', { opacity: 0.16 }),
    P(hexD(60, 58, 46), d.lin([[0, T.hi], [0.45, T.c], [1, T.lo]], 0.15, 0, 0.85, 1), { ...stroke(I, 12), ...round }),
    P(hexD(60, 58, 46), d.lin([[0, T.hi], [0.45, T.c], [1, T.lo]], 0.15, 0, 0.85, 1), { ...stroke(d.lin([[0, T.hi], [0.45, T.c], [1, T.lo]], 0.15, 0, 0.85, 1), 6.5), ...round }),
    P(hexD(60, 58, 36), d.lin(inner), { ...stroke(mix(T.lo, I, 0.5), 5), ...round }),
    P('M30 44L60 26.500L90 44', null, stroke('#FFFFFF', 3, { opacity: 0.28 })),
    P('M20 40L20 62M26 30L44 19.500', null, stroke('#FFFFFF', 3.4, { opacity: 0.75 })),
    mark,
    ribbon,
    locked ? nest(icon('candado', { size: null }), 70, 78, 40, 40) : null,
    !locked && tk === 'oro' ? [glint(104, 26, 7, '#FFFFFF', twk(animated)), glint(14, 78, 4.5, '#FFE66D', twk(animated, 'tga-d3'))] : null,
  ]));
  return s;
}
