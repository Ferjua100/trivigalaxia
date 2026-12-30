// TriviGalaxia · «El Gran Viaje» · PIEZAS COMUNES a todos los mapas (SVG dibujado por código).
// Lo que no cambia de un mapa a otro: la hoja de símbolos, los emblemas y sus siluetas de sello, las fichas, el dado,
// las cintas, la Gran Estrella y el mobiliario que cualquier mapa puede reutilizar (puertas doradas, bandeja del dado,
// banderín de salida, marca de cada pareja de remolinos, planeta de estación).
// Un mapa IMPORTA de aquí lo que quiera; aquí no se toca nada para hacer un mapa (docs/TABLERO-MAPAS.md).
import { el, g, P, C, E, R, f, stroke, root, defs, use, tint, shade, ink, mix, starD, eye, cheeks } from '../core.js';
import { planetEl } from '../planets.js';
import { avatarEl } from '../avatars.js';
import { lumiEl } from '../mascot.js';
import { RAD, NIGHT, GOLD, GOLD_INK, tr, nest, text, outlined, kit } from './base.js';
import { STYLE_SEAL, tripPacks, shortName, tagName, textW, ribbonSize } from './reglas.js';

// ═════════════════════════ Hoja de símbolos compartida ═════════════════════════
// Un <svg> oculto guarda UNA copia de cada planeta, de Lumi y de cada emblema; el tablero, los pasaportes, la leyenda y
// los botones los pintan con <use>. Así la pantalla entera se queda en pocos miles de nodos.
let sheet = null;
export function theSheet() {
  if (!sheet || !sheet.svg.isConnected) { const d = defs(), svg = el('svg', { class: 'tb-sprite', width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' }, [d.el]); document.body.appendChild(svg); sheet = { svg, d, K: kit(d), ids: new Map() }; }
  return sheet;
}
export const sprite = (key, make) => { const S = theSheet(); if (!S.ids.has(key)) S.ids.set(key, make(S)); return S.ids.get(key); };
export const sig = (n) => n.outerHTML.replace(/\s(id|href)="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, 'url()');
/**
 * Símbolo de un planeta (caja de 100×100). Se guarda una sola copia, con cara; quien lo quiere sin cara la apaga con la
 * clase tb-noface (una variable CSS que hereda el <use>). Si no se localiza el grupo de la cara, se guarda otra copia sin ella.
 */
export function planetSyms(pack) {
  return sprite(`planet:${pack.id}`, (S) => {
    const withFace = planetEl(pack, { size: null, animated: false, face: true }), plain = planetEl(pack, { size: null, animated: false, face: false });
    let split = false;
    const walk = (a, b) => {
      if (split || a.children.length === b.children.length) { for (let i = 0; i < a.children.length && !split; i++) if (b.children[i] && a.children[i].children.length) walk(a.children[i], b.children[i]); return; }
      if (a.children.length !== b.children.length + 1) return;
      let i = 0; while (i < b.children.length && sig(a.children[i]) === sig(b.children[i])) i++;
      a.children[i].classList.add('tb-face'); split = true;
    };
    walk(withFace, plain);
    const face = S.d.sym(nest(withFace, 0, 0, 100, 100));
    return { face, plain: split ? face : S.d.sym(nest(plain, 0, 0, 100, 100)), split };
  });
}
/** El planeta de un paquete pintado con <use>, centrado en (0,0) en una caja de lado `size` (el cuerpo mide un tercio). */
export function usePlanet(pack, size, face = false) {
  const ps = planetSyms(pack);
  return use(face ? ps.face : ps.plain, { class: !face && ps.split ? 'tb-noface' : null, transform: `translate(${f(-size / 2)} ${f(-size / 2)}) scale(${f(size) / 100})` });
}
/** Lumi pintada con <use>, con la esquina de arriba a la izquierda en (0,0) y `w` de ancho (su caja es de 240×260). */
export const useLumi = (w) => use(sprite('lumi', (S) => S.d.sym(nest(lumiEl({ size: null, mood: 'happy', animated: false }), 0, 0, 240, 260))), { transform: `scale(${f(w / 240 * 1000) / 1000})` });
/**
 * El avatar de un jugador como <svg> suelto pintado con <use> (quieto): la misma cara sale en su ficha, en su pasaporte y
 * en la tarjeta del turno, y así solo se dibuja una vez. Para un avatar que se mueve, avatarEl() directamente.
 * @param {string|object} avatar   @param {{title?:string}} o
 */
export function avatarUse(avatar, { title } = {}) {
  const s = root('0 0 100 100', { size: null, title, cls: 'tga-avatar' });
  s.appendChild(use(sprite(`avatar:${typeof avatar === 'string' ? avatar : JSON.stringify(avatar)}`, (S) => S.d.sym(nest(avatarEl(avatar, { size: null }), 0, 0, 100, 100)))));
  return s;
}
/**
 * El planeta grande de una estación, listo para el lienzo VIVO: quieto (un <use>) mientras no se juega en él y con el
 * hueco donde board.setLiveStation() monta el planeta animado. Todos los mapas pintan así sus planetas de estación
 * (el tablero busca .tb-station[data-pack]). `extra`: lo que el mapa quiera pintar por DEBAJO (lunas, anillos…).
 * @param {object} st  casilla de estación, con st.pack y st.planet { x, y, size }
 */
export function stationPlanet(st, extra = null) {
  return g({ class: 'tb-station', 'data-pack': st.pack.id, transform: tr(st.planet.x, st.planet.y) }, [
    extra,
    g({ class: 'tb-station__still' }, [usePlanet(st.pack, st.planet.size, true)]),
    g({ class: 'tb-station__planet' }),
  ]);
}
/** Quita del documento la hoja de símbolos compartida (planetas, Lumi y emblemas). Llámalo al salir del modo. */
export function releaseSheet() { sheet?.svg.remove(); sheet = null; }

// ═════════════════════════ Emblemas ═════════════════════════
// Diez siluetas de sello bien distintas entre sí. Cada planeta de la partida lleva la suya (pack.seal, la reparte
// tripPacks): el emblema se reconoce por el borde, por el planeta y por su cara, nunca solo por el color.
export const SEAL_OF = (pack) => pack.seal ?? STYLE_SEAL[pack.style] ?? 'flor';
export function sealD(r, kind) {
  const p = (a, rr) => `${f(Math.cos(a * RAD) * rr)} ${f(Math.sin(a * RAD) * rr)}`, q = (x, y) => `${f(x * r)} ${f(y * r)}`;
  const ring = (n, seg, r0, a0 = -90) => { let d = `M${p(a0, r0)}`; for (let i = 0; i < n; i++) d += seg(a0 + i * 360 / n, 360 / n); return d + 'Z'; };
  switch (kind) {
    case 'sol': return ring(14, (a, th) => `L${p(a + th / 2, r * 1.06)}L${p(a + th, r * 0.84)}`, r * 0.84);
    case 'copo': return ring(6, (a, th) => `L${p(a + th * 0.36, r * 0.74)}L${p(a + th / 2, r * 1.13)}L${p(a + th * 0.64, r * 0.74)}L${p(a + th, r * 0.94)}`, r * 0.94, -60);
    case 'gema': return ring(6, (a, th) => `L${p(a + th - 14, r * 1.06)}L${p(a + th, r * 1.06)}`, r * 1.06, -83);
    case 'engranaje': return ring(8, (a, th) => `L${p(a + th * 0.2, r * 0.84)}L${p(a + th * 0.3, r * 1.07)}L${p(a + th * 0.7, r * 1.07)}L${p(a + th * 0.8, r * 0.84)}L${p(a + th, r * 0.84)}`, r * 0.84, -90 - 22.5);
    case 'llama': return ring(9, (a, th) => `Q${p(a + th * 0.2, r * 0.94)} ${p(a + th * 0.8, r * 1.1)}Q${p(a + th * 0.5, r * 0.9)} ${p(a + th, r * 0.84)}`, r * 0.84);
    case 'nube': return ring(7, (a, th) => { const ch = 2 * r * 0.86 * Math.sin(th * RAD / 2) * 0.6; return `A${f(ch)} ${f(ch)} 0 0 1 ${p(a + th, r * 0.86)}`; }, r * 0.86, -90 - 180 / 7);
    case 'trebol': return ring(4, (a, th) => { const ch = 2 * r * 0.78 * Math.sin(th * RAD / 2) * 0.54; return `A${f(ch)} ${f(ch)} 0 1 1 ${p(a + th, r * 0.78)}`; }, r * 0.78, -45);
    case 'escudo': return `M${q(-0.94, -0.9)}Q${q(-0.46, -0.72)} ${q(0, -1.02)}Q${q(0.46, -0.72)} ${q(0.94, -0.9)}L${q(0.94, 0.08)}Q${q(0.9, 0.8)} ${q(0, 1.13)}Q${q(-0.9, 0.8)} ${q(-0.94, 0.08)}Z`;
    case 'sello': {   // sello de correos: cuadrado con el borde dentado
      const hs = 0.9, n = 4, st = 2 * hs / n; let d = `M${q(-hs, -hs)}`;
      const side = (x0, y0, ux, uy) => { for (let i = 0; i < n; i++) { const x1 = x0 + ux * st * (i + 1), y1 = y0 + uy * st * (i + 1); d += `A${f(r * st * 0.5)} ${f(r * st * 0.56)} 0 0 1 ${q(x1, y1)}`; } };
      side(-hs, -hs, 1, 0); side(hs, -hs, 0, 1); side(hs, hs, -1, 0); side(-hs, hs, 0, -1);
      return d + 'Z';
    }
    default: return ring(10, (a, th) => `Q${p(a + th / 2, r * 1.15)} ${p(a + th, r * 0.9)}`, r * 0.9);   // flor
  }
}
/** La silueta de un planeta en pequeño y en oro: la «marca» que acompaña a su nombre en cintas y botones. */
export function sealMark(K, pack, r) {
  return [P(sealD(r, SEAL_OF(pack)), K.gold(), stroke(GOLD_INK, Math.max(1.4, r * 0.16))), C(0, 0, r * 0.46, pack.colors[1], stroke(GOLD_INK, Math.max(1, r * 0.1)))];
}
/** Emblema de un planeta: sello dorado con el planeta real, con su cara, dentro. Centrado en (0,0), radio r. */
export function emblemNodes(K, pack, r = 50, { ribbons = false } = {}) {
  const [c0, c1] = pack.colors, seal = sealD(r, SEAL_OF(pack));
  const tail = (sg) => g({ transform: `translate(0 ${f(r * 0.66)}) rotate(${sg * 17})` }, [
    P(`M${f(-r * 0.3)} 0H${f(r * 0.3)}V${f(r * 0.86)}L0 ${f(r * 0.66)}L${f(-r * 0.3)} ${f(r * 0.86)}Z`, K.memo(`tail${c0}${c1}`, () => K.d.lin([[0, shade(c1, 0.15)], [0.5, c0], [1, shade(c1, 0.1)]], 0, 0, 1, 0)), stroke(ink(c1, 0.42), r * 0.05)),
    P(`M${f(-r * 0.13)} ${f(r * 0.05)}V${f(r * 0.68)}M${f(r * 0.13)} ${f(r * 0.05)}V${f(r * 0.68)}`, null, stroke('#FFFFFF', r * 0.045, { opacity: 0.55 })),
  ]);
  return [
    ribbons ? [tail(1), tail(-1)] : null,
    P(seal, K.gold(), stroke(GOLD_INK, r * 0.07)),
    P(`M${f(-r * 0.76)} ${f(-r * 0.42)}A${f(r * 0.88)} ${f(r * 0.88)} 0 0 1 ${f(-r * 0.18)} ${f(-r * 0.86)}`, null, stroke('#FFFFFF', r * 0.07, { opacity: 0.8 })),
    C(0, 0, r * 0.72, GOLD_INK, { opacity: 0.55 }),
    C(0, 0, r * 0.68, K.memo(`emb${pack.id}`, () => K.d.rad([[0, mix(c0, '#1B1F6B', 0.5)], [1, mix(c1, '#0A0C33', 0.72)]], 0.5, 0.4, 0.75)), stroke(GOLD[0], r * 0.045)),
    usePlanet(pack, r * (pack.style === 'rings' ? 1.84 : 1.52), true),
    ribbons ? P(starD(0, r * 0.84, r * 0.2, r * 0.095), '#FFFFFF', stroke(GOLD_INK, r * 0.04)) : null,
  ];
}
/** Hueco del pasaporte: bandeja oscura con la silueta del sello en puntos y el planeta que falta, apagado. */
export function emblemSlotNodes(K, pack, r = 50) {
  return [
    P(sealD(r * 0.96, SEAL_OF(pack)), '#1A1F6B', { opacity: 0.9 }),
    P(sealD(r * 0.96, SEAL_OF(pack)), null, stroke('#C9D0FF', r * 0.07, { 'stroke-dasharray': `${f(r * 0.03)} ${f(r * 0.17)}` })),
    g({ opacity: 0.8 }, [usePlanet(pack, r * (pack.style === 'rings' ? 1.7 : 1.42))]),
  ];
}
/**
 * Emblema como <svg> suelto.
 * @param {{id:string,name:string,colors:string[],style:string}} pack
 * @param {{size?:number|null, earned?:boolean, ribbons?:boolean, title?:string}} o  earned=false: el hueco que espera en el pasaporte
 */
export function emblemEl(pack, { size = 64, earned = true, ribbons = false, title } = {}) {
  pack = tripPacks([pack])[0];
  const s = root(ribbons ? '-64 -62 128 148' : '-60 -60 120 120', { size, title: title ?? (earned ? `Emblema de ${shortName(pack)}` : `Falta el emblema de ${shortName(pack)}`), cls: `tb-emblem${earned ? '' : ' tb-emblem--empty'}` });
  s.appendChild(use(sprite(`${earned ? 'e' : 'h'}${ribbons ? 'r' : ''}:${pack.id}:${pack.seal}`, (S) => S.d.sym(g(null, earned ? emblemNodes(S.K, pack, 50, { ribbons }) : emblemSlotNodes(S.K, pack, 50))))));
  return s;
}

// ═════════════════════════ Fichas ═════════════════════════
/** Marca de forma de un jugador. Cabe en un círculo de radio r. */
export function shapeMark(shape, r, fill = '#FFFFFF') {
  switch (shape) {
    case 'estrella': return P(starD(0, 0, r, r * 0.46, 5), fill);
    case 'triangulo': return P(`M0 ${f(-r * 0.92)}L${f(r * 0.9)} ${f(r * 0.66)}L${f(-r * 0.9)} ${f(r * 0.66)}Z`, fill, { 'stroke-linejoin': 'round', stroke: fill, 'stroke-width': r * 0.2 });
    case 'circulo': return C(0, 0, r * 0.74, fill);
    case 'rombo': return P(`M0 ${f(-r)}L${f(r * 0.8)} 0L0 ${f(r)}L${f(-r * 0.8)} 0Z`, fill);
    case 'cuadrado': return R(-r * 0.68, -r * 0.68, r * 1.36, r * 1.36, r * 0.24, fill);
    default: return P(`M${f(r * 0.3)} ${f(-r * 0.9)}A${f(r * 0.92)} ${f(r * 0.92)} 0 1 0 ${f(r * 0.9)} ${f(r * 0.4)}A${f(r * 0.7)} ${f(r * 0.7)} 0 0 1 ${f(r * 0.3)} ${f(-r * 0.9)}Z`, fill);
  }
}
/** Chapa suelta con la forma del jugador (para pasaportes y paneles). */
export function shapeEl(player, { size = 22 } = {}) {
  const s = root('-12 -12 24 24', { size, cls: 'tb-shape' });
  s.appendChild(g(null, [C(0, 0, 11.4, ink(player.color, 0.42)), C(0, 0, 9.4, player.color), shapeMark(player.shape, 5.8)]));
  return s;
}
/**
 * Etiqueta con el nombre de una ficha: pastilla oscura con el borde del color del jugador. Centrada en (0,0).
 * Devuelve { node, w, fit() }: fit() vuelve a medir el texto cuando ya está en pantalla (y con la fuente cargada).
 */
export function tagNodes(player) {
  const name = tagName(player), c = player.color, size = 25;
  let w = Math.max(62, textW(name, size) + 30);
  const rect = R(-w / 2, -15.5, w, 31, 15.5, '#0B0E33', stroke(c, 3)), label = text(0, 8.3, name, size, '#FFFFFF');
  const tag = { node: g({ class: 'tb-tk__tag' }, [rect, label]), w, fit() { const tl = label.getComputedTextLength?.() ?? 0; if (tl > 0) { tag.w = w = Math.max(62, tl + 30); rect.setAttribute('x', f(-w / 2)); rect.setAttribute('width', f(w)); } return tag; } };
  return tag;
}
/**
 * Ficha: el avatar real del jugador dentro de la cúpula de su platillo. El ancla (0,0) es el centro de la casilla.
 * Aro, platillo, chapa y etiqueta van del color del jugador, y la chapa lleva su forma.
 * Quien tiene el turno se enciende (.is-turn en un padre): una peana y un haz de luz de su color bajo el platillo.
 * @param {{name:string, avatar:string|object, color:string, shape:string}} player
 */
export function tokenNodes(K, player, { label = true } = {}) {
  const c = player.color, I = ink(c, 0.42);
  const lights = [-27, -14, 0, 14, 27].map((x, i) => C(x, -8.6 - Math.abs(x) * 0.09, 2.8, i % 2 ? '#FFFFFF' : '#FFF3B0'));
  const tag = label ? tagNodes(player) : null;
  if (tag) tag.node.setAttribute('transform', 'translate(0 30.5)');
  return g({ class: 'tb-tk' }, [
    g({ class: 'tb-tk__turn' }, [
      P('M-46 6L-66 -158H66L46 6Z', K.memo(`beam${c}`, () => K.d.lin([[0, tint(c, 0.5), 0], [0.55, tint(c, 0.4), 0.3], [1, tint(c, 0.3), 0.75]], 0, -158, 0, 6, true))),
      E(0, 8, 66, 23, K.glow(tint(c, 0.35), 0.95)),
      E(0, 8, 57, 19, shade(c, 0.35), stroke('#FFFFFF', 3.4)),
      E(0, 8, 46, 14.5, c, { opacity: 0.9 }),
      E(0, 8, 57, 19, null, stroke('#FFFFFF', 4, { class: 'tb-ping tb-tk__ping' })),
    ]),
    E(0, 10, 34, 10, NIGHT, { opacity: 0.55, class: 'tb-tk__shadow' }),
    g({ class: 'tb-tk__hop' }, [g({ class: 'tb-tk__float' }, [
      E(0, 1, 20, 7.5, K.glow(tint(c, 0.5), 0.95), { class: 'tb-tk__thrust' }),
      P('M-31 -15Q-24 3 0 3Q24 3 31 -15Z', shade(c, 0.5), stroke(I, 2.8)),
      E(0, -17, 44, 13, K.vert(tint(c, 0.5), c, shade(c, 0.3)), stroke(I, 3)),
      E(0, -20.5, 33, 6, '#FFFFFF', { opacity: 0.36 }),
      lights,
      C(0, -63, 43, I),
      C(0, -63, 40, K.vert(tint(c, 0.35), c, shade(c, 0.22))),
      C(0, -63, 34, '#FFFFFF'),
      nest(avatarUse(player.avatar), -32.5, -95.5, 65),
      P('M-34.5 -77A37 37 0 0 1 -13.5 -98', null, stroke('#FFFFFF', 3.6, { opacity: 0.85 })),
      g({ transform: 'translate(31 -32)' }, [C(0, 0, 14.5, I), C(0, 0, 12.2, K.vert(tint(c, 0.35), c)), shapeMark(player.shape, 7.8)]),
    ])]),
    tag?.node,
  ]);
}
/** Ficha como <svg> suelto (para listas, salas de espera o la galería). */
export function tokenEl(player, { size = 96, label = false, title } = {}) {
  const d = defs(), s = root(label ? '-60 -140 120 192' : '-52 -112 104 128', { size, title: title ?? `Ficha de ${tagName(player)}`, cls: 'tb-token-art' });
  s.appendChild(d.el);
  s.appendChild(tokenNodes(kit(d), player, { label }));
  return s;
}

// ═════════════════════════ Dado ═════════════════════════
export const PIPS = { 1: [[0.5, 0.5]], 2: [[0.27, 0.27], [0.73, 0.73]], 3: [[0.24, 0.24], [0.5, 0.5], [0.76, 0.76]], 4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]], 5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]], 6: [[0.27, 0.22], [0.73, 0.22], [0.27, 0.5], [0.73, 0.5], [0.27, 0.78], [0.73, 0.78]] };
export const SIDES = { 1: [2, 3], 2: [1, 3], 3: [1, 2], 4: [1, 5], 5: [1, 4], 6: [2, 3] };     // las dos caras que se ven al lado de la de arriba
/**
 * Dado de la casa en tres caras: cubo de nata con puntos añiles; la cara de arriba es el resultado.
 * Centrado en (0,0), unos 100 de ancho. Devuelve { node, cube, medal, set(n) }.
 */
export function diceNodes(K) {
  const d = K.d, dot = (x, y, rr, fill, op) => el('circle', { cx: x, cy: y, r: rr, fill, opacity: op });   // la cara mide 1×1: hace falta más finura que C()
  // cada una de las tres caras a la vista guarda sus seis dibujos de puntos; al rodar solo se enciende uno (nada se crea ni se borra)
  const faces = [['matrix(46 25 -46 25 0 -53)', 0.105], ['matrix(46 25 0 52 -46 -28)', 0.1], ['matrix(46 -25 0 52 0 -3)', 0.1]].map(([m, rr], i) => {
    const sets = [1, 2, 3, 4, 5, 6].map((v) => g({ display: 'none' }, PIPS[v].flatMap(([x, y]) => [dot(x, y, rr, i === 0 ? '#2A1F7A' : '#4338A8'), i === 0 ? dot(x - rr * 0.28, y - rr * 0.3, rr * 0.3, '#FFFFFF', 0.4) : null])));
    return { node: g({ transform: m }, sets), sets, on: 0 };
  });
  const num = text(0, 16.5, '', 50, '#5A3200', { 'font-weight': 700 });
  const medal = g({ class: 'tb-dice__medal', transform: 'translate(46 -54)' }, [g({ class: 'tb-dice__medalpop' }, [
    C(0, 3.4, 33, '#8A4B00'), C(0, 0, 33, K.gold(), stroke(GOLD_INK, 3.2)), C(0, 0, 26, null, stroke('#FFFBE0', 2.2, { opacity: 0.9 })),
    P('M-24 -12A27 27 0 0 1 -9 -25', null, stroke('#FFFFFF', 3.8, { opacity: 0.9 })), num,
  ])]);
  const cube = g({ class: 'tb-dice__cube' }, [
    P('M0 -53L46 -28V24L0 49L-46 24V-28Z', '#3B2FA8', stroke('#3B2FA8', 15)),
    P('M-46 -28L0 -3V49L-46 24Z', K.memo('dieL', () => d.lin([[0, '#E9ECFF'], [1, '#C9CEF8']])), stroke('#DDE1FF', 8)),
    P('M0 -3L46 -28V24L0 49Z', K.memo('dieR', () => d.lin([[0, '#C2C8F6'], [1, '#9DA5E8']])), stroke('#B3BAF2', 8)),
    P('M0 -53L46 -28L0 -3L-46 -28Z', K.memo('dieT', () => d.lin([[0, '#FFFFFF'], [1, '#F1F3FF']])), stroke('#FFFFFF', 8)),
    P('M-46 -28L0 -3L46 -28M0 -3V49', null, stroke('#FFFFFF', 3, { opacity: 0.95 })),
    P('M-38 -32L0 -51', null, stroke('#FFFFFF', 3, { opacity: 0.9 })),
    faces.map((c) => c.node),
  ]);
  const shadow = E(0, 53, 44, 8.5, NIGHT, { opacity: 0.45, class: 'tb-dice__shadow' });
  const node = g({ class: 'tb-dice' }, [shadow, cube, medal]);
  const set = (n, { medal: show = true } = {}) => {
    const v = [n, ...(SIDES[n] ?? SIDES[1])];
    faces.forEach((c, i) => { if (c.on === v[i]) return; if (c.on) c.sets[c.on - 1].setAttribute('display', 'none'); c.sets[v[i] - 1].removeAttribute('display'); c.on = v[i]; });
    num.textContent = String(n);
    node.classList.toggle('has-medal', show);
    node.dataset.value = n;
  };
  return { node, cube, shadow, medal, set };
}
/** Dado como <svg> suelto. `svg.setValue(n)` cambia la cara. */
export function diceEl({ size = 120, value = 1, medal = false, title } = {}) {
  const d = defs(), s = root('-62 -92 146 158', { size, title: title ?? `Dado: ${value}`, cls: 'tb-dice-art' });
  s.appendChild(d.el);
  const die = diceNodes(kit(d));
  s.appendChild(die.node);
  s.setValue = (n, o) => { die.set(n, { medal, ...o }); s.setAttribute('aria-label', `Dado: ha salido un ${n}`); };
  s.setValue(value);
  return s;
}

// ═════════════════════════ Cinta con nombre ═════════════════════════
/** Cinta con un nombre. mark: nodos de la marca del planeta (su silueta de sello), que va delante del nombre. */
export function ribbon(K, x, y, str, color, size = 26, { textFill = '#FFFFFF', mark = null } = {}) {
  const { w, h: hh, tail: t } = ribbonSize(str, size, !!mark), I = ink(color, 0.42), shift = mark ? size * 0.5 : 0;
  const tail = (sg) => P(`M${f(sg * (w / 2 - 4))} ${f(-hh / 2 + 6)}H${f(sg * (w / 2 + t))}L${f(sg * (w / 2 + t - 8))} 4L${f(sg * (w / 2 + t))} ${f(hh / 2 + 6)}H${f(sg * (w / 2 - 4))}Z`, shade(color, 0.42), stroke(I, 2.6));
  return g({ transform: tr(x, y) }, [
    tail(-1), tail(1),
    R(-w / 2, -hh / 2, w, hh, 9, K.vert(tint(color, 0.25), shade(color, 0.12)), stroke(I, 2.8)),
    R(-w / 2 + 5, -hh / 2 + 4, w - 10, hh * 0.28, 5, '#FFFFFF', { opacity: 0.22 }),
    mark ? g({ transform: `translate(${f(-w / 2 + size * 0.72)} 0)` }, mark) : null,
    outlined(shift, size * 0.35, str, size, textFill, I, size * 0.2),
  ]);
}

// ═════════════════════════ Mobiliario del tablero (opcional: cada mapa decide si lo usa) ═════════════════════════
/** Marca propia de cada pareja de remolinos (no solo el color): «a» un rayo, «b» un corazón, «c» una luna. */
export function wormMark(pair, s, fill = '#FFFFFF') {
  if (pair === 'c') return P(`M${f(s * 0.3)} ${f(-s * 0.9)}A${f(s * 0.92)} ${f(s * 0.92)} 0 1 0 ${f(s * 0.9)} ${f(s * 0.4)}A${f(s * 0.7)} ${f(s * 0.7)} 0 0 1 ${f(s * 0.3)} ${f(-s * 0.9)}Z`, fill);
  return pair === 'a' ? P(`M${f(s * 0.25)} ${f(-s)}L${f(-s * 0.7)} ${f(s * 0.15)}H${f(-s * 0.05)}L${f(-s * 0.3)} ${f(s)}L${f(s * 0.7)} ${f(-s * 0.2)}H${f(s * 0.05)}Z`, fill)
    : P(`M0 ${f(s * 0.9)}C${f(-s * 1.5)} ${f(-s * 0.1)} ${f(-s * 0.75)} ${f(-s * 1.15)} 0 ${f(-s * 0.4)}C${f(s * 0.75)} ${f(-s * 1.15)} ${f(s * 1.5)} ${f(-s * 0.1)} 0 ${f(s * 0.9)}Z`, fill);
}
/**
 * Banderín de «Salida» junto a la casilla donde empiezan todas las fichas (con radio `r`, centrada en (0,0)).
 * @param {{side?:-1|1, lift?:number}} o  side: a qué lado de la casilla (−1, izquierda) · lift: cuánto se sube, en radios, para no pisar la vecina
 */
export function startFlag(K, r, { side = -1, lift = 0 } = {}) {
  return g({ transform: tr(side * r * (side < 0 ? 1.02 : 2.92), -r * (0.5 + lift)) }, [
    P(`M0 ${f(r * 0.9)}V${f(-r * 1.1)}`, null, stroke('#3B2500', 6.5)), P(`M0 ${f(r * 0.9)}V${f(-r * 1.1)}`, null, stroke('#FFE9A8', 3)),
    P(`M0 ${f(-r * 1.14)}H${f(-r * 2.08)}L${f(-r * 1.86)} ${f(-r * 0.74)}L${f(-r * 2.08)} ${f(-r * 0.34)}H0Z`, K.vert('#FF8FB1', '#E0336B'), stroke('#7A1548', 2.6)),
    outlined(-r * 0.95, -r * 0.55, 'Salida', r * 0.53, '#FFFFFF', '#7A1548', r * 0.1),
    C(0, -r * 1.18, r * 0.11, K.gold(), stroke(GOLD_INK, 1.6)),
  ]);
}
/** Bandeja del dado: aro dorado con fondo de terciopelo. */
export function trayNodes(K, r) {
  return [
    E(0, r * 0.2, r * 1.08, r * 0.98, NIGHT, { opacity: 0.5 }),
    C(0, r * 0.13, r, K.goldSide(), stroke(GOLD_INK, 3)),
    C(0, 0, r, K.gold(), stroke(GOLD_INK, 3)),
    C(0, 0, r * 0.95, null, stroke('#FFFBE0', 2, { opacity: 0.8 })),
    C(0, 0, r * 0.83, K.memo('velvet', () => K.d.rad([[0, '#5B3FD0'], [0.7, '#3A2596'], [1, '#24166B']], 0.5, 0.42, 0.62)), stroke('#1A0F52', 3)),
    C(0, r * 0.05, r * 0.7, null, stroke('#FFFFFF', 1.6, { 'stroke-dasharray': '2 9', opacity: 0.35 })),
    P(`M${f(-r * 0.86)} ${f(-r * 0.3)}A${f(r * 0.91)} ${f(r * 0.91)} 0 0 1 ${f(-r * 0.3)} ${f(-r * 0.86)}`, null, stroke('#FFFFFF', 3.2, { opacity: 0.75 })),
  ];
}
/**
 * Puerta dorada de una pasarela, vista desde arriba: dos postes y una reja que cruza el camino.
 * Cerrada hasta que el jugador del turno tiene todos los emblemas. Abierta (.is-gates-open), las dos hojas quedan
 * abatidas hacia dentro, el umbral se llena de luz que late y unos galones grandes señalan por dónde se entra.
 * Ejes locales: x a lo largo de la pasarela (hacia la Gran Estrella), y de lado a lado. `deg` es el giro, para dejar derechos los postes.
 */
export function gateNodes(K, hw, deg) {
  const post = (y) => g({ transform: `translate(0 ${f(y)}) rotate(${f(-deg)})` }, [
    E(0, 5, 15, 13, NIGHT, { opacity: 0.5 }), C(0, 3.5, 13, K.goldSide(), stroke(GOLD_INK, 2.4)), C(0, 0, 13, K.gold(), stroke(GOLD_INK, 2.4)),
    P(starD(0, 0, 8.4, 3.9, 5), '#FFFBE0', stroke('#C98A12', 1.4)), P('M-9 -5A10.5 10.5 0 0 1 -3 -10', null, stroke('#FFFFFF', 2.2, { opacity: 0.9 })),
  ]);
  let pickets = '';
  for (let y = -hw + 15; y <= hw - 15; y += 11) pickets += `M-7 ${f(y)}H7`;
  const leaf = (sg) => { const y = sg * hw, len = hw * 0.92; let pk = ''; for (let x = 13; x <= len - 6; x += 11) pk += `M${f(x)} ${f(y - sg * 7)}V${f(y + sg * 7)}`; return [P(`M0 ${f(y - 6)}H${f(len)}M0 ${f(y + 6)}H${f(len)}`, null, stroke('#3B2500', 8.5)), P(pk, null, stroke('#3B2500', 7)), P(`M0 ${f(y - 6)}H${f(len)}M0 ${f(y + 6)}H${f(len)}`, null, stroke('#FFD23F', 4.6)), P(pk, null, stroke('#FFE9A8', 3.2))]; };
  const chev = [0, 1, 2].map((i) => `M${f(10 + i * 19)} ${f(-hw * 0.48)}L${f(26 + i * 19)} 0L${f(10 + i * 19)} ${f(hw * 0.48)}`).join('');
  return [
    g({ class: 'tb-gate__open' }, [
      g({ class: 'tb-gate__glow' }, [E(hw * 0.5, 0, hw * 2.1, hw * 1.7, K.glow('#FFF3B0', 0.95))]),
      P(`M0 ${f(-hw)}V${f(hw)}`, null, stroke('#FFFFFF', 6, { opacity: 0.95, 'stroke-dasharray': '0.1 12' })),
      leaf(-1), leaf(1),
      g({ class: 'tb-gate__chev' }, [P(chev, null, stroke('#7A4B00', 13)), P(chev, null, stroke('#FFFFFF', 6.5))]),
    ]),
    g({ class: 'tb-gate__bars' }, [
      P(`M0 ${f(-hw)}V${f(hw)}`, null, stroke(NIGHT, 26, { opacity: 0.4 })),
      P(`M-6 ${f(-hw)}V${f(hw)}M6 ${f(-hw)}V${f(hw)}`, null, stroke('#3B2500', 8.5)), P(pickets, null, stroke('#3B2500', 7)),
      P(`M-6 ${f(-hw)}V${f(hw)}M6 ${f(-hw)}V${f(hw)}`, null, stroke('#FFD23F', 4.6)), P(pickets, null, stroke('#FFE9A8', 3.2)),
    ]),
    post(-hw), post(hw),
  ];
}
/** Cartel de la puerta. Cerrada: un candado y cuántos emblemas hacen falta (el sello pequeño es un emblema). Abierta: «¡Entra!». */
export function gateSign(K, n) {
  return [
    g({ class: 'tb-gate__lock' }, [
      R(-43, -18, 86, 36, 18, NIGHT, { opacity: 0.4, transform: 'translate(0 4)' }),
      R(-43, -18, 86, 36, 18, '#0B0E33', stroke('#FFD23F', 3)),
      g({ transform: 'translate(-24 1)' }, [P('M-6 -3V-8A6 6 0 0 1 6 -8V-3', null, stroke('#FFE9A8', 3.4)), R(-9.5, -3.5, 19, 15, 4, K.gold(), stroke(GOLD_INK, 2)), C(0, 3.5, 2.5, GOLD_INK)]),
      text(2, 8.5, String(n), 25, '#FFF3C4', { 'font-weight': 700 }),
      g({ transform: 'translate(25 0)' }, [P(sealD(11, 'flor'), K.gold(), stroke(GOLD_INK, 1.8)), C(0, 0, 5.6, '#3A46C2', stroke(GOLD_INK, 1.2))]),
    ]),
    g({ class: 'tb-gate__enter' }, [
      R(-52, -20, 104, 40, 20, NIGHT, { opacity: 0.4, transform: 'translate(0 4)' }),
      R(-52, -20, 104, 40, 20, K.gold(), stroke(GOLD_INK, 3)),
      R(-46, -15, 92, 12, 6, '#FFFFFF', { opacity: 0.4 }),
      text(0, 9, '¡Entra!', 26, '#5A3200', { 'font-weight': 700 }),
    ]),
  ];
}

// ═════════════════════════ La Gran Estrella ═════════════════════════
export const RE = 74;      // radio de la esfera
export function flamesD(n, r0, r1, twist) {
  let dd = '';
  const p = (a, r) => `${f(Math.cos(a * RAD) * r)} ${f(Math.sin(a * RAD) * r)}`;
  for (let i = 0; i < n; i++) { const a0 = (i / n) * 360, a1 = a0 + 360 / n, am = a0 + 180 / n + twist; dd += `${i ? 'L' : 'M'}${p(a0, r0)}Q${p(a0 + 90 / n, r0 * 1.04)} ${p(am, r1)}Q${p(a1 - 60 / n, r0 * 1.1)} ${p(a1, r0)}`; }
  return dd + 'Z';
}
/**
 * La Gran Estrella: un sol con corona de llamas, rayos cortos que giran despacio y su cinta dorada.
 * Devuelve { halo: luz fija, rays: rayos que giran (por debajo de las casillas), body: la esfera con su cara }.
 */
export function greatStar(K, { ribbonSize = 21, name = true } = {}) {
  const d = K.d, rays = [];
  for (let i = 0; i < 12; i++) { const a = i * 30, w = i % 2 ? 4 : 6.5, len = RE * (i % 2 ? 1.62 : 1.9); rays.push(`M${f(Math.cos((a - w) * RAD) * RE)} ${f(Math.sin((a - w) * RAD) * RE)}L${f(Math.cos(a * RAD) * len)} ${f(Math.sin(a * RAD) * len)}L${f(Math.cos((a + w) * RAD) * RE)} ${f(Math.sin((a + w) * RAD) * RE)}Z`); }
  return {
    halo: [C(0, 0, RE * 2.7, d.rad([[0, '#FFE066', 0.7], [0.38, '#FFB020', 0.42], [0.7, '#FF7B00', 0.14], [1, '#FF7B00', 0]], 0, 0, RE * 2.7, true))],
    rays: [g({ class: 'tb-spin tb-spin--slow' }, [P(rays.join(''), d.rad([[0, '#FFF3B0', 0.9], [0.6, '#FFD23F', 0.5], [1, '#FF9F1C', 0.05]], 0, 0, RE * 1.9, true))])],
    body: [
      g({ class: 'tb-spin tb-spin--mid tb-spin--rev' }, [P(flamesD(13, RE * 1.02, RE * 1.5, 9), d.rad([[0, '#FFB020'], [0.7, '#FF7B00'], [1, '#FF5D2E', 0.85]], 0, 0, RE * 1.5, true))]),
      g({ class: 'tb-spin tb-spin--mid' }, [P(flamesD(11, RE * 1.0, RE * 1.33, -8), d.rad([[0, '#FFE066'], [0.75, '#FFC21A'], [1, '#FFA51F']], 0, 0, RE * 1.33, true))]),
      C(0, 0, RE, d.rad([[0, '#FFFDE8'], [0.3, '#FFEE8A'], [0.72, '#FFC928'], [1, '#FF9A10']], 0.38, 0.32, 0.8), stroke('#E67E00', 3.2)),
      g({ opacity: 0.5, 'clip-path': d.clip(C(0, 0, RE - 2)) }, [
        P(`M${-RE} 22Q-28 4 0 24T${RE} 17V${RE}H${-RE}Z`, '#FF9A10', { opacity: 0.55 }),
        P(`M${-RE} -30Q-32 -46 -4 -32T${RE} -39`, null, stroke('#FFFDE8', 5, { opacity: 0.7 })),
      ]),
      P(`M${f(-RE * 0.86)} ${f(-RE * 0.3)}A${f(RE * 0.92)} ${f(RE * 0.92)} 0 0 1 ${f(-RE * 0.3)} ${f(-RE * 0.86)}`, null, stroke('#FFFFFF', 4.5, { opacity: 0.8 })),
      g({ class: 'tb-beat' }, [
        P(starD(0, -4, RE * 0.7, RE * 0.36), '#FFFBE0', stroke('#FFFBE0', 9)),
        P(starD(0, -4, RE * 0.7, RE * 0.36), null, stroke('#F5A300', 2.6, { opacity: 0.55 })),
        eye(-13, -5, 6, { color: '#6B3A00' }), eye(13, -5, 6, { color: '#6B3A00' }),
        P('M-8 8Q0 16 8 8', null, stroke('#6B3A00', 3)),
        cheeks(0, 5, 23, 4.8, '#FF8A5B', 0.6),
      ]),
      name ? starRibbon(K, ribbonSize) : null,
    ],
  };
}
/**
 * La cinta «Gran Estrella», para el mapa que la quiera en otro sitio: greatStar(K, { name: false }) y esta, centrada
 * también en la estrella. y: a qué altura, en radios de la esfera (1,5 = debajo; negativo = encima).
 */
export const starRibbon = (K, size = 21, { y = 1.5 } = {}) => ribbon(K, 0, RE * y, 'Gran Estrella', '#E08A00', size, { textFill: '#FFF8DC' });
/** La Gran Estrella como <svg> suelto (para la leyenda, la ceremonia final o la sala de espera). */
export function greatStarEl({ size = 160, animated = true, name = false, title = 'La Gran Estrella' } = {}) {
  const d = defs(), s = root(name ? '-150 -150 300 300' : '-150 -150 300 300', { size, title, cls: `tb-gstar${animated ? '' : ' tb-still'}` });
  const st = greatStar(kit(d), { name });
  s.appendChild(d.el);
  s.appendChild(g(null, [st.halo, st.rays, st.body]));
  return s;
}

// ═════════════════════════ Lo que pintan igual todos los mapas ═════════════════════════
// Un mapa aporta sus cinco dibujos de casilla, `draw`: { planet(K, pack, r, { gold }), station(K, pack, r), worm(K, pair, r) →
// { base, live, badge }, comet(K, r), lumi(K, r) }, y su decorado; montarlos en su sitio y con sus clases es de aquí.
/** El dibujo de una casilla, centrado en (0,0). */
export const cellArt = (K, c, draw) => (c.kind === 'station' ? draw.station(K, c.pack, c.r) : c.kind === 'worm' ? draw.worm(K, c.pair, c.r).base : c.kind === 'comet' ? draw.comet(K, c.r) : c.kind === 'lumi' ? draw.lumi(K, c.r) : draw.planet(K, c.pack, c.r, { gold: c.arm != null }));
/** Las casillas del lienzo FIJO (todas menos la Gran Estrella). `order`: para pintarlas de atrás adelante · `skip(c)`: las que el mapa pinta aparte. */
export function cellsNode(K, L, draw, order = null, skip = null) {
  const list = L.cells.filter((c) => !c.star && !skip?.(c)); if (order) list.sort(order);
  return g({ class: 'tb-l-cells' }, list.map((c) => g({ transform: tr(c.x, c.y), class: `tb-cell tb-cell--${c.kind}`, 'data-cell': c.id }, cellArt(K, c, draw))));
}
/** Los remolinos del lienzo VIVO: lo que gira y su marca. */
export const wormsNode = (K, L, draw, skip = null) => L.cells.filter((c) => c.kind === 'worm' && !skip?.(c)).map((c) => { const w = draw.worm(K, c.pair, c.r); return g({ transform: tr(c.x, c.y) }, [w.live, w.badge]); });
/**
 * Una puerta dorada con su cartel, en el lienzo VIVO (board.setGates() la abre).
 * @param {{x,y,ang,sign:{x,y}}} door  dónde va y hacia dónde mira   @param {string} way  el camino que se ilumina al abrirse (path)   @param {number} hw  medio ancho
 */
export const gateNode = (K, L, door, way, hw) => g({ class: 'tb-gate' }, [
  P(way, null, stroke('#FFE680', L.r.arm * 2 + 30 * L.k, { class: 'tb-gate__way' })),
  g({ transform: `translate(${f(door.x)} ${f(door.y)}) rotate(${f(door.ang / RAD)})` }, gateNodes(K, hw, door.ang / RAD)),
  g({ transform: tr(door.sign.x, door.sign.y, L.k), class: 'tb-gate__sign' }, gateSign(K, L.packs.length)),
]);
/** Los iconos que son iguales en todos los mapas: la Gran Estrella y la puerta (null si no es ninguno de los dos). */
export function sharedIcon(K, kind, { n = 6 } = {}) {
  if (kind === 'star') { const st = greatStar(K, { name: false }); return g({ transform: 'scale(0.37)' }, [st.halo, st.rays, st.body]); }
  if (kind === 'gate') return [g({ transform: 'rotate(90) scale(1.25)' }, gateNodes(K, 34, 90)), g({ transform: 'scale(1.1)' }, gateSign(K, n))];
  return null;
}
/** Los tonos de las estaciones en las miniaturas: tres que se repiten. En pequeño lo que se reconoce es la FORMA del mapa, no el color de cada estación. */
export const THUMB_TONES = ['#8FD3FF', '#E7C6FF', '#FFD9A0'];
