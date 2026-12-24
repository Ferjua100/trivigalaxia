// TriviGalaxia · Arte — «El Gran Viaje»: el tablero del modo de mesa.
//
// El tablero es un MAPA ESTELAR ilustrado: un sendero cerrado de 32 casillas que serpentea entre los planetas de la
// partida, dos pasarelas doradas en espiral que llevan a la Gran Estrella, remolinos que hacen de atajo y bichos por
// los rincones. Todo es SVG dibujado por código con las piezas reales del juego (planetEl, avatarEl, lumiEl…).
// Demo jugable sin servidor: public/dev/tablero.html (su «pegamento» está en public/dev/tablero.js).
// Cómo se usa, por qué es así y qué queda para el motor: docs/TABLERO.md §4.
//
//   GEOMETRÍA (funciones puras, sin DOM: el mapa como DATOS; el día del motor se mudan a shared/ para que el servidor mande)
//     boardLayout({ vertical, planets })      casillas, sendero, pasarelas y carteles (apaisado 1500×1080 o de pie 1040×1500)
//     tripPacks(packs)                        los planetas de UNA partida: colores asegurados y una silueta de sello distinta cada uno
//     boardSpec(layout, packs)                reparte estaciones, planetas y casillas especiales y coloca las cintas (3, 4 o 6 planetas)
//     reachable(spec, from, steps, opts)      casillas a las que se llega con el dado → [{ id, path }]
//     cellName(cell) · shortName(pack) · tagName(player)      nombres para botones, lectores de pantalla y etiquetas
//
//   PIEZAS (comunes a cualquier mapa)
//     boardEl(spec)                           el tablero: tres lienzos apilados (fijo, vivo y juego) con sus movimientos
//     tokenNodes(K, player) · tokenEl()       la ficha: el avatar del jugador en la cúpula de su platillo, con su color y su forma
//     diceNodes(K) · diceEl()                 el dado de tres caras con la medalla dorada del número
//     emblemEl(pack) · passportEl(player)     el emblema de cada planeta y la libreta donde se sellan
//     cellIconEl(kind) · greatStarEl()        iconos de casilla para leyendas y botones; la Gran Estrella suelta
//     shapeEl(player) · PLAYER_STYLES         la chapa con la forma de cada jugador (nunca solo el color)
//
//   MOVIMIENTOS (métodos de boardEl; los que tardan devuelven una promesa que se cumple al acabar)
//     board.setTokens(players) · setTurn(i) · setLit(from, options, onPick) · setHot(id) · clearLit() · setGates(open) · setLiveStation(id)
//     board.roll(n)         tirada del dado y número gigante      board.move(i, path)    casilla a casilla
//     board.warp(i)         el remolino se traga la ficha        board.comet(i)         cometa (tira otra vez)
//     board.starArrive(i)   llegada a la Gran Estrella           board.burst(id) · pause(on) · pointOf(id) · destroy()
//
//   MOMENTOS (capas HTML sobre la pantalla; las que piden algo son modales de verdad: ver modalLayer)
//     questionIntro(host, …)    paso a la pregunta (el planeta crece desde su casilla)
//     emblemCeremony(host, …)   ganar un emblema, que vuela a su hueco del pasaporte
//     planetChooser(host, …)    casilla de Lumi: elegir planeta        boardBanner(host, …)   cartel breve («¡Tiras otra vez!»)
//     victoryCeremony(host, …)  ganar la partida                       modalLayer(host, capa) deja inerte lo de debajo y lleva el foco
//     boardCamera(stage, board) cámara para móvil: zum según la pantalla, sigue a la ficha, encuadra los destinos, arrastre y pellizco
//     releaseSheet()            al salir del modo: quita la hoja de símbolos compartida
//
// Estilos y animaciones: public/css/tablero.css (clases tb-*). Solo transform y opacity; sin filtros.
// Rendimiento: el lienzo fijo no se anima NUNCA (se pinta una vez; lo que pasa sobre una casilla se dibuja en el lienzo de
// juego), los planetas, Lumi y los emblemas se guardan UNA vez en una hoja de símbolos y se pintan con <use>, y solo se
// anima el planeta de la estación en juego. En reposo: unas 30 animaciones y unas 60 capas.
// Limpieza: board.destroy(), camera.destroy() y releaseSheet() no dejan oyentes, temporizadores ni nodos detrás.
// Respeta «menos movimiento» (.reduce-motion / prefers-reduced-motion), alto contraste (.high-contrast) y «texto grande».
import { el, g, P, C, E, R, f, stroke, root, defs, use, tint, shade, ink, mix, lum, rng, starD, spark, sparkD, polar, eye, cheeks } from './core.js';
import { planetEl } from './planets.js';
import { avatarEl } from './avatars.js';
import { lumiEl } from './mascot.js';
import { rocketEl, ufoEl, chestEl } from './scenes.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180;
const FONT = 'Fredoka, Nunito, system-ui, sans-serif', FONT_BODY = 'Nunito, system-ui, sans-serif';
const INK = '#141038', NIGHT = '#03051C';
const GOLD = ['#FFF3B0', '#FFD23F', '#F08A00'], GOLD_INK = '#7A4B00';
const tr = (x, y, s) => `translate(${f(x)} ${f(y)})${s != null ? ` scale(${f(s * 100) / 100})` : ''}`;
const nest = (node, x, y, w, h = w) => { node.setAttribute('x', f(x)); node.setAttribute('y', f(y)); node.setAttribute('width', f(w)); node.setAttribute('height', f(h)); return node; };
const text = (x, y, str, size, fill, more) => el('text', { x: f(x), y: f(y), 'font-family': FONT, 'font-size': size, 'font-weight': 600, 'text-anchor': 'middle', fill, ...more }, str);
const outlined = (x, y, str, size, fill, line = INK, w = size * 0.28, more) => text(x, y, str, size, fill, { stroke: line, 'stroke-width': f(w), 'stroke-linejoin': 'round', 'paint-order': 'stroke', ...more });
const italic = (x, y, str, size, more) => el('text', { x: f(x), y: f(y), 'font-family': FONT_BODY, 'font-size': size, 'font-style': 'italic', 'font-weight': 800, fill: '#C9D0FF', 'text-anchor': 'middle', ...more }, str);
/** «Planeta Númerix» → «Númerix». */
export const shortName = (pack) => String(pack?.name ?? '').replace(/^Planet[a]?\s+/i, '');
const poly = (pts, close) => pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('') + (close ? 'Z' : '');
/** Curva suave (Catmull-Rom) que pasa por todos los puntos. */
function smooth(pts) {
  if (pts.length < 3) return poly(pts);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}
/** Roca o mancha irregular cerrada. */
function rockD(rnd, cx, cy, r, n = 7, v = 0.28) {
  const pts = [], a0 = rnd() * TAU;
  for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n, k = 1 - v + rnd() * v * 2; pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k * 0.86]); }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  let m = mid(pts[n - 1], pts[0]), d = `M${f(m[0])} ${f(m[1])}`;
  for (let i = 0; i < n; i++) { m = mid(pts[i], pts[(i + 1) % n]); d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(m[0])} ${f(m[1])}`; }
  return d + 'Z';
}
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const calm = () => typeof matchMedia === 'function' && (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion'));
/** Elemento HTML. props: class, text, on<evento>, y el resto atributos. */
const h = (tag, props, kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of [].concat(kids ?? [])) if (c != null && c !== false) e.append(c);
  return e;
};

// ═════════════════════════ Geometría (pura: sin DOM) ═════════════════════════
/** Radios base, en unidades del mapa apaisado: casilla, estación y casilla de pasarela. */
export const CELL_R = 40, PAD_R = 61, ARM_R = 36;
export const LOOP_N = 32, ARM_N = 5, STAR_ID = LOOP_N + ARM_N * 2;
/** Casilla de salida (la puerta de arriba) y las dos puertas de las pasarelas. */
export const START_ID = 24, GATE_TOP = 24, GATE_BOTTOM = 8;
const ANCHOR_T = [0, 1, 3, 4, 5, 7], GAPS = [3, 7, 3, 3, 7, 3];
/** Qué anclas llevan estación según cuántos planetas se juegan (0 = punta derecha, y siguen en el sentido del reloj). */
const STATIONS_FOR = { 6: [5, 0, 1, 2, 3, 4], 4: [5, 1, 2, 4], 3: [5, 1, 3] };
const WORM = { 22: 'a', 10: 'a', 26: 'b', 6: 'b' }, WORM_MATE = { 22: 10, 10: 22, 26: 6, 6: 26 };
const SPECIAL = { 2: 'comet', 18: 'comet', 14: 'lumi', 30: 'lumi' };
const SPARE = ['comet', 'lumi', 'comet'];      // lo que ponen las anclas que se quedan sin estación
export const WORM_COLORS = { a: ['#35E6D2', '#0E8FA6'], b: ['#FF7AD9', '#B4309A'] };
export const WORM_NAMES = { a: 'Remolino del rayo', b: 'Remolino del corazón' };

/**
 * El mapa: un sendero cerrado de 32 casillas que ondula alrededor del centro (cuatro salientes y cuatro entrantes,
 * donde se asoman los planetas) y dos pasarelas en espiral de 5 casillas que acaban en la Gran Estrella.
 * Las estaciones son más anchas que las casillas: cada tramo reparte su hueco entre las que tiene.
 * @param {{vertical?:boolean, planets?:3|4|6}} o   vertical: el mismo mapa transpuesto, para pantallas de pie
 */
export function boardLayout({ vertical = false, planets = 6 } = {}) {
  let W = 1500, H = vertical ? 1040 : 1080, cx = 750, cy = vertical ? 524 : 552;
  const k = vertical ? 1.07 : 1, RX = vertical ? 578 : 572, RY = vertical ? 372 : 392, AMP = 0.15, NS = 960;
  const r = { cell: CELL_R * k, pad: PAD_R * k, arm: ARM_R * k, k };
  const raw = (t) => { const w = Math.cos(4 * t), q = 1 + AMP * w - 0.125 * Math.max(0, w) ** 2 * Math.sin(t) ** 2 + 0.012 * Math.sin(3 * t + 0.6); return [cx + RX * Math.cos(t) * q, cy + RY * Math.sin(t) * q]; };
  const S = []; let L = 0;
  for (let i = 0; i <= NS; i++) { const p = raw(i / NS * TAU); if (i) L += Math.hypot(p[0] - S[i - 1][0], p[1] - S[i - 1][1]); S.push([p[0], p[1], L]); }
  const atLen = (s) => {
    s = ((s % L) + L) % L;
    let lo = 0, hi = NS;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m][2] <= s) lo = m; else hi = m; }
    const a = S[lo], b = S[hi], q = (s - a[2]) / Math.max(1e-6, b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
  };
  const lenAt = (t) => S[Math.round(t / TAU * NS)][2];
  const stationAnchors = STATIONS_FOR[planets] ?? STATIONS_FOR[6];
  const rOf = (a) => (stationAnchors.includes(a) ? r.pad : r.cell);
  const cells = [];
  ANCHOR_T.forEach((tk, a) => {
    const s0 = lenAt(tk * Math.PI / 4), s1 = a < 5 ? lenAt(ANCHOR_T[a + 1] * Math.PI / 4) : L, n = GAPS[a];
    const rA = rOf(a), rB = rOf((a + 1) % 6), gap = (s1 - s0 - rA - rB - 2 * r.cell * n) / (n + 1);
    cells.push({ s: s0, anchor: a, inside: a === 0 || a === 3, station: stationAnchors.includes(a) });
    for (let i = 1; i <= n; i++) cells.push({ s: s0 + rA + gap * i + r.cell * (2 * i - 1) });
  });
  cells.forEach((c, i) => {
    const p = atLen(c.s), q = atLen(c.s + 6);
    Object.assign(c, { id: i, x: p[0], y: p[1], ang: Math.atan2(q[1] - p[1], q[0] - p[0]), loop: true, r: c.station ? r.pad : r.cell, next: [(i + 1) % LOOP_N, (i + LOOP_N - 1) % LOOP_N] });
  });

  // pasarelas: de la puerta dorada (arriba / abajo) a la Gran Estrella, girando las dos en el mismo sentido
  const SWEEP = 122 * RAD, R1 = 176, arms = [];
  [GATE_TOP, GATE_BOTTOM].forEach((gate, n) => {
    const G0 = cells[gate], r0 = Math.hypot(G0.x - cx, G0.y - cy), a0 = Math.atan2(G0.y - cy, G0.x - cx);
    const at = (u) => { const e = 1 - (1 - u) ** 2, rr = r0 + (R1 - r0) * e, a = a0 + SWEEP * u ** 1.45; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
    const pts = []; let La = 0;
    for (let i = 0; i <= 240; i++) { const p = at(i / 240); if (i) La += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); pts.push([p[0], p[1], La]); }
    const s0 = r.cell + r.arm + 34 * k;                   // deja sitio a la puerta entre el sendero y la primera casilla
    for (let i = 1; i <= ARM_N; i++) {
      const s = s0 + (La - s0) * (i - 1) / (ARM_N - 1), j = pts.findIndex((p) => p[2] >= s - 1e-6), id = LOOP_N + n * ARM_N + i - 1;
      cells.push({ id, x: pts[j][0], y: pts[j][1], arm: n, step: i, r: r.arm, next: [i === 1 ? gate : id - 1, i === ARM_N ? STAR_ID : id + 1] });
    }
    cells[gate].next.push(LOOP_N + n * ARM_N);
    cells[gate].gate = n;
    const jg = pts.findIndex((p) => p[2] >= (r.cell + s0 - r.arm) / 2 + 2), pg = pts[jg], pg2 = pts[jg + 4];
    // sitios posibles para el cartel del candado: junto a la puerta o junto al primer tramo de la pasarela, a un lado o al otro
    const signs = [];
    for (const s of [pg[2], s0 + (La - s0) / (ARM_N - 1) * 0.5, s0 + (La - s0) / (ARM_N - 1) * 1.5]) {
      const j = pts.findIndex((p) => p[2] >= s), a = pts[j], b = pts[Math.min(240, j + 4)], an = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (const sg of [1, -1]) signs.push({ x: a[0] - Math.sin(an) * (r.arm + 64 * k) * sg, y: a[1] + Math.cos(an) * (r.arm + 64 * k) * sg, far: signs.length >> 1 });
    }
    arms.push({ pts: pts.filter((_, i) => i % 6 === 0).map((p) => [p[0], p[1]]), gate, door: { x: pg[0], y: pg[1], ang: Math.atan2(pg2[1] - pg[1], pg2[0] - pg[0]), signs } });
  });
  cells.push({ id: STAR_ID, x: cx, y: cy, star: true, r: 96, next: [LOOP_N + ARM_N - 1, LOOP_N + ARM_N * 2 - 1] });

  // el cartel del candado va fuera del camino: en el sitio más despejado (lejos de las casillas, la bandeja del dado y la Gran Estrella)
  for (const a of arms) {
    const free = (p) => Math.min(Math.hypot(606 - p.x, 322 * H / 1080 - p.y) - 150 * k, ...cells.map((c) => Math.hypot(c.x - p.x, c.y - p.y) - c.r - (c.star ? 70 : c.loop ? 34 * k : 0))) - p.far * 14 * k;
    a.door.sign = a.door.signs.reduce((best, p) => (free(p) > free(best) ? p : best));
    delete a.door.signs;
  }
  const loopPts = S.filter((_, i) => i % 8 === 0).map((p) => [p[0], p[1]]);
  const W0 = W, H0 = H;
  if (vertical) {
    const sw = (p) => { const t = p[0]; p[0] = p[1]; p[1] = t; };
    cells.forEach((c) => { const t = c.x; c.x = c.y; c.y = t; if (c.ang != null) c.ang = Math.PI / 2 - c.ang; });
    loopPts.forEach(sw); arms.forEach((a) => { a.pts.forEach(sw); const t = a.door.x; a.door.x = a.door.y; a.door.y = t; a.door.ang = Math.PI / 2 - a.door.ang; const s = a.door.sign; [s.x, s.y] = [s.y, s.x]; });
    [W, H, cx, cy] = [H, W, cy, cx];
  }
  /** Coloca un punto pensado para el mapa apaisado (1500×1080) en el mapa actual. */
  const place = (x, y) => (vertical ? [y * H0 / 1080, x] : [x, y]);
  return { W, H, cx, cy, vertical, planets, cells, loopPts, arms, place, r, k };
}

/**
 * Reparte los planetas de la partida por el mapa.
 * @param {object} layout  boardLayout({ planets: packs.length })
 * @param {Array<{id:string,name:string,colors:string[],style:string}>} packs  3, 4 o 6 planetas del manifiesto
 */
export function boardSpec(layout, packs) {
  packs = tripPacks(packs);
  const { cells, cx, cy, r } = layout, stations = [], spares = [];
  for (const c of cells) { c.kind = c.star ? 'star' : 'planet'; delete c.pack; delete c.planet; delete c.pair; delete c.mate; }
  let si = 0, sp = 0;
  const order = STATIONS_FOR[packs.length] ?? STATIONS_FOR[6];
  const spot = (c, size) => {   // dónde va el planeta (o el paraje) de un ancla: hacia fuera en las esquinas, hacia dentro en las puntas
    const dx = c.x - cx, dy = c.y - cy, m = Math.hypot(dx, dy), sg = c.inside ? -1 : 1, D = size * 0.33 + c.r - (c.inside ? 2 : 8) * r.k;
    return { x: c.x + sg * dx / m * D, y: c.y + sg * dy / m * D, size };
  };
  for (const a of order) {
    const c = cells.find((x) => x.anchor === a), pack = packs[si++ % packs.length];
    c.kind = 'station'; c.pack = pack;
    c.planet = spot(c, (c.inside ? 232 : 262) * r.k);
    stations.push(c);
  }
  for (const c of cells) {
    if (c.anchor == null || c.kind === 'station') continue;
    c.kind = SPARE[sp++ % SPARE.length];
    spares.push({ cell: c, ...spot({ ...c, r: r.pad }, 240 * r.k) });
  }
  for (const c of cells) {
    if (c.kind !== 'planet') continue;
    if (WORM[c.id]) { c.kind = 'worm'; c.pair = WORM[c.id]; c.mate = WORM_MATE[c.id]; } else if (SPECIAL[c.id]) c.kind = SPECIAL[c.id];
  }
  // casillas normales: todos los planetas salen las mismas veces y ninguna repite el de su vecina
  let n = 0;
  for (const c of cells) {
    if (c.kind !== 'planet') continue;
    const near = c.next.map((id) => cells[id]?.pack?.id);
    let p = packs[(n * (packs.length === 4 ? 3 : 5) + 2) % packs.length];
    for (let t = 0; t < packs.length && near.includes(p.id); t++) p = packs[(packs.indexOf(p) + 1) % packs.length];
    c.pack = p; n++;
  }
  const spec = { ...layout, packs, stations, spares };
  for (const st of stations) st.label = labelSpot(spec, st);
  return spec;
}

/** Colores por defecto de un planeta sin pintar (los mismos que usa planetEl). */
const PACK_COLORS = ['#7C5CFF', '#4B3BC4', '#FFD166'];
/**
 * Los planetas de UNA partida, listos para dibujar: copia de cada uno con sus tres colores asegurados y su SILUETA de
 * sello (`seal`), distinta para cada planeta de la partida: la de su estilo si está libre y, si no, la siguiente libre.
 * Así dos planetas del mismo estilo nunca comparten silueta. Úsalos para todo: tablero, pasaportes y ceremonias.
 */
export function tripPacks(packs) {
  if (packs.every((p) => p && p.seal && p.colors?.length >= 3)) return packs;
  const used = new Set();
  return packs.map((p, i) => {
    const cols = Array.isArray(p?.colors) ? p.colors.filter((c) => typeof c === 'string') : [];
    let seal = STYLE_SEAL[p?.style] ?? SEAL_ORDER[0];
    if (used.has(seal)) seal = SEAL_ORDER.find((s) => !used.has(s)) ?? seal;
    used.add(seal);
    return { ...p, id: String(p?.id ?? `planeta-${i + 1}`), name: String(p?.name ?? `Planeta ${i + 1}`), style: p?.style ?? 'rings', colors: [cols[0] ?? PACK_COLORS[0], cols[1] ?? cols[0] ?? PACK_COLORS[1], cols[2] ?? PACK_COLORS[2]], seal };
  });
}
/** Silueta de sello preferida de cada estilo de planeta y el orden en que se reparten las que quedan libres. */
const STYLE_SEAL = { rings: 'flor', stripes: 'sol', continents: 'escudo', spots: 'nube', gas: 'trebol', crystals: 'gema', craters: 'engranaje', lava: 'llama', ice: 'copo' };
const SEAL_ORDER = ['sello', 'escudo', 'gema', 'engranaje', 'copo', 'sol', 'trebol', 'flor', 'llama', 'nube'];
export const SEAL_NAMES = { flor: 'flor', sol: 'sol', escudo: 'escudo', nube: 'nube', trebol: 'trébol', gema: 'gema', engranaje: 'engranaje', llama: 'llama', copo: 'copo de nieve', sello: 'sello cuadrado' };

// ───── encajes: cajas y círculos en unidades del mapa (para que cintas, parajes, etiquetas y flechas no pisen nada) ─────
const boxAt = (x, y, w, hh) => ({ x0: x - w / 2, y0: y - hh / 2, x1: x + w / 2, y1: y + hh / 2 });
const boxHit = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
/** Cuánto se mete un círculo en una caja (0 = no se tocan). */
const circleHit = (b, cx, cy, r) => { const dx = cx - Math.min(b.x1, Math.max(b.x0, cx)), dy = cy - Math.min(b.y1, Math.max(b.y0, cy)); return Math.max(0, r - Math.hypot(dx, dy)); };
const outside = (b, L, m = 8) => Math.max(0, m - b.x0) + Math.max(0, m - b.y0) + Math.max(0, b.x1 - (L.W - m)) + Math.max(0, b.y1 - (L.H - m));
const ribbonSize = (str, size, mark) => ({ w: str.length * size * 0.57 + size * (mark ? 2.5 : 1.5), h: size * 1.52, tail: size * 0.62 });
/** Radio del cuerpo de un planeta pintado en una caja de lado `size`. */
const bodyR = (pack, size) => size * (pack.style === 'rings' ? 0.27 : 0.33);
/**
 * Dónde va la cinta con el nombre de una estación: pegada a su planeta, en el punto de su borde que menos pise las
 * casillas, las otras cintas, la bandeja del dado y el borde del mapa (se prueban ocho sitios; gana debajo si empatan).
 */
function labelSpot(spec, st) {
  const { x: px, y: py, size } = st.planet, k = spec.k, fs = 27 * k, R0 = bodyR(st.pack, size), { w, h: hh, tail } = ribbonSize(shortName(st.pack), fs, true);
  const [tx, ty] = spec.place(606, 322);
  let best = null;
  const dy = size * 0.3 + 4 * k, face = boxAt(px, py + R0 * 0.1, R0 * 1.05, R0 * 0.62);
  for (const [n, [ox, oy]] of [[0, dy], [-R0 * 0.6, dy], [R0 * 0.6, dy], [0, -dy], [-R0 * 0.6, -dy], [R0 * 0.6, -dy], [-R0 * 0.5 - w * 0.34, R0 * 0.66], [R0 * 0.5 + w * 0.34, R0 * 0.66], [-R0 * 1.1, dy], [R0 * 1.1, dy]].entries()) {
    const x = px + ox, y = py + oy;
    const b = boxAt(x, y, w + tail * 2, hh + 10);
    let cost = n * 0.6 + outside(b, spec, 10) * 30 + boxHit(b, face) * 0.02;
    for (const c of spec.cells) cost += circleHit(b, c.x, c.y, c.r + 2) * (c === st ? 3 : 1.4);
    cost += circleHit(b, tx, ty, 80 * k) * 2;
    for (const o of spec.stations) if (o !== st) { if (o.label) cost += boxHit(b, o.label.box) * 0.05; cost += circleHit(b, o.planet.x, o.planet.y, bodyR(o.pack, o.planet.size)) * 1.2; }
    if (!best || cost < best.cost) best = { x, y, fs, cost, box: boxAt(x, y, w + tail * 2, hh) };
  }
  return best;
}

/**
 * Casillas a las que se llega con `steps` pasos exactos sin volver sobre tus pasos. A las pasarelas solo se entra con
 * todos los emblemas (canEnterArms), y a la Gran Estrella se llega aunque sobren pasos.
 * @returns {Array<{id:number, path:number[]}>}
 */
export function reachable(spec, from, steps, { canEnterArms = false } = {}) {
  const out = new Map();
  const walk = (id, prev, left, path) => {
    if (left === 0) { if (!out.has(id)) out.set(id, path); return; }
    const c = spec.cells[id];
    if (c.star) return;
    for (const n of c.next) {
      if (n === prev) continue;
      const nc = spec.cells[n];
      if ((nc.arm != null || nc.star) && !canEnterArms && c.arm == null) continue;
      if (nc.star && left > 1) { if (!out.has(n)) out.set(n, [...path, n]); continue; }
      walk(n, id, left - 1, [...path, n]);
    }
  };
  walk(from, -1, steps, []);
  return [...out].map(([id, path]) => ({ id, path }));
}

/** Nombre de una casilla para botones y lectores de pantalla. */
export function cellName(c) {
  if (c.star) return 'Gran Estrella';
  if (c.kind === 'station') return `Estación ${shortName(c.pack)}`;
  if (c.kind === 'worm') return WORM_NAMES[c.pair];
  if (c.kind === 'comet') return 'Cometa';
  if (c.kind === 'lumi') return 'Casilla de Lumi';
  return shortName(c.pack);
}

// ═════════════════════════ Caja de pinturas (degradados y símbolos compartidos por lienzo) ═════════════════════════
function kit(d) {
  const cache = new Map();
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  return {
    d, memo,
    ball: (c) => memo(`ball${c}`, () => d.rad([[0, tint(c, 0.55)], [0.5, c], [1, shade(c, 0.38)]])),
    glow: (c, op = 0.5) => memo(`glow${c}${op}`, () => d.rad([[0, c, op], [0.5, c, op * 0.42], [1, c, 0]], 0.5, 0.5, 0.5)),
    vert: (a, b, c2) => memo(`v${a}${b}${c2}`, () => d.lin(c2 ? [[0, a], [0.5, b], [1, c2]] : [[0, a], [1, b]])),
    gold: () => memo('gold', () => d.lin([[0, GOLD[0]], [0.5, GOLD[1]], [1, GOLD[2]]], 0.2, 0, 0.8, 1)),
    /** Tapa de una casilla: la luz viene de arriba a la izquierda, como en los botones del juego. */
    cap: (c0, c1) => memo(`cap${c0}${c1}`, () => d.rad([[0, tint(c0, 0.62)], [0.5, c0], [1, mix(c0, c1, 0.82)]], 0.34, 0.26, 0.9)),
    /** Canto de una casilla (el «labio» de los botones). */
    side: (c1) => memo(`side${c1}`, () => d.lin([[0, shade(c1, 0.3)], [0.32, tint(c1, 0.12)], [0.62, c1], [1, shade(c1, 0.6)]], 0, 0, 1, 0)),
    goldSide: () => memo('goldside', () => d.lin([[0, '#A85F00'], [0.3, '#FFC93C'], [0.62, '#E0900A'], [1, '#7A4300']], 0, 0, 1, 0)),
  };
}

// ═════════════════════════ Hoja de símbolos compartida ═════════════════════════
// Un <svg> oculto guarda UNA copia de cada planeta, de Lumi y de cada emblema; el tablero, los pasaportes, la leyenda y
// los botones los pintan con <use>. Así la pantalla entera se queda en pocos miles de nodos.
let sheet = null;
function theSheet() {
  if (!sheet || !sheet.svg.isConnected) { const d = defs(), svg = el('svg', { class: 'tb-sprite', width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' }, [d.el]); document.body.appendChild(svg); sheet = { svg, d, K: kit(d), ids: new Map() }; }
  return sheet;
}
const sprite = (key, make) => { const S = theSheet(); if (!S.ids.has(key)) S.ids.set(key, make(S)); return S.ids.get(key); };
const sig = (n) => n.outerHTML.replace(/\s(id|href)="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, 'url()');
/**
 * Símbolo de un planeta (caja de 100×100). Se guarda una sola copia, con cara; quien lo quiere sin cara la apaga con la
 * clase tb-noface (una variable CSS que hereda el <use>). Si no se localiza el grupo de la cara, se guarda otra copia sin ella.
 */
function planetSyms(pack) {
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
function usePlanet(pack, size, face = false) {
  const ps = planetSyms(pack);
  return use(face ? ps.face : ps.plain, { class: !face && ps.split ? 'tb-noface' : null, transform: `translate(${f(-size / 2)} ${f(-size / 2)}) scale(${f(size) / 100})` });
}
const useLumi = (w) => use(sprite('lumi', (S) => S.d.sym(nest(lumiEl({ size: null, mood: 'happy', animated: false }), 0, 0, 240, 260))), { transform: `scale(${f(w / 240 * 1000) / 1000})` });

// ═════════════════════════ Casillas ═════════════════════════
const LIP = 0.2;    // altura del canto, en radios
const shadowUnder = (r) => E(0, r * (LIP + 0.2), r * 1.07, r * 0.96, NIGHT, { opacity: 0.5 });
const glossArc = (r, op = 0.6) => [
  P(`M${f(-r * 0.8)} ${f(-r * 0.3)}A${f(r * 0.86)} ${f(r * 0.86)} 0 0 1 ${f(-r * 0.2)} ${f(-r * 0.83)}`, null, stroke('#FFFFFF', Math.max(2.4, r * 0.1), { opacity: op })),
  C(-r * 0.84, -r * 0.06, Math.max(1.4, r * 0.05), '#FFFFFF', { opacity: op }),
];
/** Casilla con relieve: sombra, canto y tapa (el «hundirse» al caer una ficha lo pinta press() en el lienzo de juego). */
const candy = (r, sideFill, sideInk, cap) => [shadowUnder(r), C(0, r * LIP, r, sideFill, stroke(sideInk, 2.8)), g({ class: 'tb-cap' }, cap)];

/** Casilla de planeta: una tecla del color del planeta con el planeta en pequeño dentro (se reconoce por el dibujo). */
function planetCell(K, pack, r, { gold = false } = {}) {
  const [c0, c1] = pack.colors, I = ink(c1, 0.45);
  return candy(r, gold ? K.goldSide() : K.side(c1), gold ? GOLD_INK : I, [
    gold ? C(0, 0, r, K.gold(), stroke(GOLD_INK, 2.8)) : C(0, 0, r, K.cap(c0, c1), stroke(I, 2.8)),
    gold ? C(0, 0, r * 0.84, K.cap(c0, c1), stroke(I, 2.2)) : null,
    P(sealD(r * 0.7, SEAL_OF(pack)), mix(shade(c1, 0.55), '#0B0E33', 0.62), stroke(tint(c0, 0.55), 2, { opacity: 0.9 })),
    usePlanet(pack, r * (pack.style === 'rings' ? 1.86 : 1.56)),
    glossArc(r),
  ]);
}
/** Marca propia de cada pareja de remolinos (no solo el color): «a» un rayo, «b» un corazón. */
function wormMark(pair, s, fill = '#FFFFFF') {
  return pair === 'a' ? P(`M${f(s * 0.25)} ${f(-s)}L${f(-s * 0.7)} ${f(s * 0.15)}H${f(-s * 0.05)}L${f(-s * 0.3)} ${f(s)}L${f(s * 0.7)} ${f(-s * 0.2)}H${f(s * 0.05)}Z`, fill)
    : P(`M0 ${f(s * 0.9)}C${f(-s * 1.5)} ${f(-s * 0.1)} ${f(-s * 0.75)} ${f(-s * 1.15)} 0 ${f(-s * 0.4)}C${f(s * 0.75)} ${f(-s * 1.15)} ${f(s * 1.5)} ${f(-s * 0.1)} 0 ${f(s * 0.9)}Z`, fill);
}
/** Remolino (agujero de gusano). Devuelve { base: lo fijo, live: los brazos que giran }. */
function wormCell(K, pair, r) {
  const [c, lo] = WORM_COLORS[pair], n = pair === 'a' ? 3 : 2;
  const arm = (j, r0, r1, turn, w, col, op) => {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12, rr = r0 + (r1 - r0) * u, a = j * TAU / n + u * turn; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    return P(smooth(pts), null, stroke(col, w, { opacity: op }));
  };
  const arms = [];
  for (let j = 0; j < n; j++) arms.push(arm(j, r * 0.16, r * 0.8, 3.3, r * 0.3, lo, 1), arm(j, r * 0.16, r * 0.8, 3.3, r * 0.16, c, 1), arm(j, r * 0.2, r * 0.68, 3.1, r * 0.05, '#FFFFFF', 0.85));
  return {
    base: [
      shadowUnder(r), C(0, 0, r * 1.5, K.glow(c, 0.4)),
      C(0, r * LIP, r, K.side(lo), stroke(ink(lo, 0.4), 2.8)),
      C(0, 0, r, '#0A0B2E', stroke(c, 3.4)),
      C(0, 0, r * 0.9, K.memo(`worm${pair}`, () => K.d.rad([[0, '#05031C'], [0.55, '#1D1260'], [1, mix(c, '#1D1260', 0.45)]], 0.5, 0.5, 0.5))),
    ],
    live: [g({ class: 'tb-spin tb-spin--worm' }, arms), C(0, 0, r * 0.19, '#05061A', stroke(tint(c, 0.6), 1.6))],
    badge: g({ transform: tr(r * 0.72, -r * 0.72) }, [C(0, 0, r * 0.36, ink(lo, 0.4)), C(0, 0, r * 0.3, c), wormMark(pair, r * 0.19, '#FFFFFF')]),
  };
}
/** Cometa: tiras otra vez. */
function cometCell(K, r) {
  const tail = K.memo('comtail', () => K.d.lin([[0, '#7BE7F7', 0], [0.6, '#7BE7F7', 0.8], [1, '#FFFFFF', 1]], 0, 0, 1, 0));
  return candy(r, K.side('#2B6FD6'), '#12306B', [
    C(0, 0, r, K.cap('#DDF6FF', '#6FC3F5'), stroke('#12306B', 2.8)),
    C(0, 0, r * 0.74, K.vert('#2B3FA8', '#141B5C'), stroke('#12306B', 1.8)),
    g({ transform: 'rotate(-38)' }, [
      P(`M${f(r * 0.3)} ${f(-r * 0.3)}Q${f(-r * 0.5)} ${f(-r * 0.42)} ${f(-r * 0.98)} ${f(-r * 0.1)}Q${f(-r * 0.5)} 0 ${f(-r * 0.9)} ${f(r * 0.26)}Q${f(-r * 0.4)} ${f(r * 0.32)} ${f(r * 0.3)} ${f(r * 0.3)}Z`, tail),
      P(`M${f(r * 0.1)} ${f(-r * 0.1)}L${f(-r * 0.6)} ${f(-r * 0.04)}M${f(r * 0.1)} ${f(r * 0.12)}L${f(-r * 0.5)} ${f(r * 0.1)}`, null, stroke('#FFFFFF', 1.8, { opacity: 0.7 })),
      C(r * 0.26, 0, r * 0.33, K.memo('comhead', () => K.d.rad([[0, '#FFFFFF'], [0.55, '#FFF3B0'], [1, '#FFC93C']])), stroke('#B36B00', 2.2)),
      E(r * 0.18, -r * 0.11, r * 0.12, r * 0.07, '#FFFFFF', { opacity: 0.9 }),
    ]),
    spark(-r * 0.3, r * 0.44, r * 0.14, '#FFFFFF'), spark(r * 0.42, -r * 0.46, r * 0.11, '#9BE8FF'),
    glossArc(r, 0.5),
  ]);
}
/** Lumi: eliges el planeta. La mascota asoma de la casilla. */
function lumiCell(K, r) {
  return candy(r, K.side('#1FA98C'), '#0B5E50', [
    C(0, 0, r, K.cap('#B8FFE4', '#2FC9A0'), stroke('#0B5E50', 2.8)),
    C(0, 0, r * 0.74, '#0F3F52', { ...stroke('#0B5E50', 1.8), 'fill-opacity': 0.8 }),
    g({ transform: `translate(${f(-r * 0.98)} ${f(-r * 1.42)})` }, [useLumi(r * 1.96)]),
    glossArc(r, 0.45),
  ]);
}
/** Estación: plataforma grande con bisel dorado y remaches, y dentro el emblema que se gana ahí. */
function padCell(K, pack, r) {
  const [c0, c1] = pack.colors, I = ink(c1, 0.45), rivets = [];
  for (let i = 0; i < 8; i++) { const [x, y] = polar(0, 0, r * 0.895, i * 45 + 22.5); rivets.push(C(x, y, r * 0.05, '#B86A00'), C(x - r * 0.012, y - r * 0.016, r * 0.024, '#FFF8D0')); }
  return [
    E(0, r * 0.36, r * 1.1, r * 1.0, NIGHT, { opacity: 0.55 }),
    C(0, r * 0.24, r, K.goldSide(), stroke(GOLD_INK, 3.2)),
    g({ class: 'tb-cap' }, [
      C(0, 0, r, K.gold(), stroke(GOLD_INK, 3.2)),
      C(0, 0, r * 0.955, null, stroke('#FFFBE0', 2, { opacity: 0.8 })),
      rivets,
      C(0, 0, r * 0.79, K.cap(c0, c1), stroke(I, 2.8)),
      C(0, 0, r * 0.62, K.vert('#2A2F8A', '#0F1245'), stroke(I, 2.4)),
      g({ transform: `scale(${f(r * 0.56 / 50 * 100) / 100})` }, emblemNodes(K, pack, 50)),
      P(`M${f(-r * 0.86)} ${f(-r * 0.3)}A${f(r * 0.91)} ${f(r * 0.91)} 0 0 1 ${f(-r * 0.3)} ${f(-r * 0.86)}`, null, stroke('#FFFFFF', 3.4, { opacity: 0.75 })),
    ]),
  ];
}
/** Banderín de «Salida» junto a la casilla donde empiezan todas las fichas. */
function startFlag(K, r) {
  return g({ transform: tr(-r * 1.02, -r * 0.5) }, [
    P(`M0 ${f(r * 0.9)}V${f(-r * 1.1)}`, null, stroke('#3B2500', 6.5)), P(`M0 ${f(r * 0.9)}V${f(-r * 1.1)}`, null, stroke('#FFE9A8', 3)),
    P(`M0 ${f(-r * 1.1)}H${f(-r * 1.74)}L${f(-r * 1.52)} ${f(-r * 0.74)}L${f(-r * 1.74)} ${f(-r * 0.38)}H0Z`, K.vert('#FF8FB1', '#E0336B'), stroke('#7A1548', 2.6)),
    outlined(-r * 0.8, -r * 0.58, 'Salida', r * 0.42, '#FFFFFF', '#7A1548', r * 0.1),
    C(0, -r * 1.14, r * 0.11, K.gold(), stroke(GOLD_INK, 1.6)),
  ]);
}

// ═════════════════════════ Emblemas ═════════════════════════
// Diez siluetas de sello bien distintas entre sí. Cada planeta de la partida lleva la suya (pack.seal, la reparte
// tripPacks): el emblema se reconoce por el borde, por el planeta y por su cara, nunca solo por el color.
const SEAL_OF = (pack) => pack.seal ?? STYLE_SEAL[pack.style] ?? 'flor';
function sealD(r, kind) {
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
function sealMark(K, pack, r) {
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
function emblemSlotNodes(K, pack, r = 50) {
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
/** Color y forma de cada jugador: nunca se distinguen solo por el color. */
export const PLAYER_STYLES = [
  { color: '#FF5B8A', shape: 'estrella' }, { color: '#3DDC84', shape: 'triangulo' }, { color: '#35C8F5', shape: 'circulo' },
  { color: '#FFC93C', shape: 'rombo' }, { color: '#B58CFF', shape: 'cuadrado' }, { color: '#FF8A3D', shape: 'luna' },
];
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
/** Nombre de un jugador tal como cabe en la etiqueta de su ficha (el juego admite 16 letras; aquí, 10 y puntos suspensivos). */
export const tagName = (player) => { const n = String(player?.name ?? '').trim() || '?'; return n.length > 11 ? `${n.slice(0, 10).trimEnd()}…` : n; };
/** Ancho aproximado de un texto en Fredoka (por letra: anchas, estrechas y normales), para cuando aún no se puede medir. */
const textW = (str, size) => [...str].reduce((w, ch) => w + (/[WMmw@]/.test(ch) ? 0.9 : /[iljtfI.,:;'!¡ ]/.test(ch) ? 0.36 : /[A-ZÁÉÍÓÚÑ]/.test(ch) ? 0.68 : 0.58), 0) * size;
/**
 * Etiqueta con el nombre de una ficha: pastilla oscura con el borde del color del jugador. Centrada en (0,0).
 * Devuelve { node, w, fit() }: fit() vuelve a medir el texto cuando ya está en pantalla (y con la fuente cargada).
 */
function tagNodes(player) {
  const name = tagName(player), c = player.color, size = 23;
  let w = Math.max(62, textW(name, size) + 30);
  const rect = R(-w / 2, -15.5, w, 31, 15.5, '#0B0E33', stroke(c, 3)), label = text(0, 7.6, name, size, '#FFFFFF');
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
      nest(avatarEl(player.avatar, { size: null }), -32.5, -95.5, 65),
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
const PIPS = { 1: [[0.5, 0.5]], 2: [[0.27, 0.27], [0.73, 0.73]], 3: [[0.24, 0.24], [0.5, 0.5], [0.76, 0.76]], 4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]], 5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]], 6: [[0.27, 0.22], [0.73, 0.22], [0.27, 0.5], [0.73, 0.5], [0.27, 0.78], [0.73, 0.78]] };
const SIDES = { 1: [2, 3], 2: [1, 3], 3: [1, 2], 4: [1, 5], 5: [1, 4], 6: [2, 3] };     // las dos caras que se ven al lado de la de arriba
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
function ribbon(K, x, y, str, color, size = 26, { textFill = '#FFFFFF', mark = null } = {}) {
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

// ═════════════════════════ Fondo: cielo, nebulosas y carta de navegación (lienzo fijo) ═════════════════════════
const circleD = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0`;
function sky(K, L) {
  const { W, H, place } = L, d = K.d, rnd = rng('cielo-gran-viaje'), out = [];
  out.push(R(0, 0, W, H, 34, d.lin([[0, '#0B0E3A'], [0.5, '#141A5C'], [1, '#0A0C30']], 0, 0, 1, 1)));
  const clip = d.clip(R(0, 0, W, H, 34));
  // nebulosas: racimos de luz suave (degradados radiales, sin filtros)
  const NEB = [
    ['#7B4DFF', 0.36, [[250, 190, 330], [90, 330, 220], [470, 60, 210]]],
    ['#E0489B', 0.28, [[1260, 200, 300], [1420, 420, 230], [1040, 70, 190]]],
    ['#22C7EE', 0.26, [[260, 890, 320], [70, 680, 200], [520, 1030, 210]]],
    ['#1FD6A8', 0.2, [[1230, 890, 300], [1440, 720, 190], [990, 1030, 190]]],
    ['#3A6BFF', 0.22, [[750, 110, 230], [750, 980, 230]]],
    ['#FF8A5B', 0.1, [[1100, 540, 210], [400, 540, 210]]],
  ];
  const neb = [];
  for (const [col, op, puffs] of NEB) for (const [x, y, r] of puffs) { const [px, py] = place(x, y); neb.push(C(px, py, r, K.glow(col, op))); }
  // nubes ilustradas: racimos de bolas con un borde de luz, como en un mapa dibujado (tres trazos por nube)
  const cloud = (x, y, sc, col) => {
    const [px, py] = place(x, y), pf = [];
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + rnd.r(-0.3, 0.3); pf.push([Math.cos(a) * 58 * rnd.r(0.7, 1.1), Math.sin(a) * 30 * rnd.r(0.7, 1.1), rnd.r(24, 40)]); }
    pf.push([0, 0, 44]);
    return g({ transform: tr(px, py, sc) }, [
      P(pf.map(([x2, y2, r]) => circleD(x2, y2, r + 5)).join(''), tint(col, 0.35), { opacity: 0.1 }),
      P(pf.map(([x2, y2, r]) => circleD(x2, y2, r)).join(''), col, { opacity: 0.2 }),
      P(pf.map(([x2, y2, r]) => circleD(x2 - r * 0.16, y2 - r * 0.2, r * 0.66)).join(''), tint(col, 0.5), { opacity: 0.12 }),
    ]);
  };
  neb.push(cloud(912, 806, 1.5, '#E0489B'), cloud(604, 300, 1.45, '#8B5CF6'), cloud(1336, 150, 1.0, '#C77DFF'), cloud(178, 1000, 0.95, '#22C7EE'), cloud(700, 46, 0.9, '#E0489B'), cloud(1200, 1020, 1.0, '#8B5CF6'), cloud(48, 560, 0.8, '#E0489B'));
  // polvo de estrellas: tres trazos con cientos de puntos
  const dust = (n, w, col, op) => { let dd = ''; for (let i = 0; i < n; i++) dd += `M${f(rnd.r(8, W - 8))} ${f(rnd.r(8, H - 8))}h0`; return P(dd, null, { stroke: col, 'stroke-width': w, 'stroke-linecap': 'round', opacity: op }); };
  let grid = '';
  for (let x = 125; x < W; x += 125) grid += `M${x} 14V${H - 14}`;
  for (let y = 125; y < H; y += 125) grid += `M14 ${y}H${W - 14}`;
  out.push(g({ 'clip-path': clip }, [
    neb,
    P(grid, null, { stroke: '#9AA6FF', 'stroke-width': 1, opacity: 0.07 }),
    dust(Math.round(W * H / 5600), 1.5, '#C9D4FF', 0.7), dust(Math.round(W * H / 17000), 2.4, '#FFFFFF', 0.8), dust(Math.round(W * H / 64000), 3.6, '#FFF3C4', 0.9),
  ]));
  // marco de carta náutica: fino, para dejarle el sitio a las casillas
  out.push(
    R(4, 4, W - 8, H - 8, 31, null, { stroke: '#2B3399', 'stroke-width': 8, opacity: 0.95 }),
    R(4, 4, W - 8, H - 8, 31, null, { stroke: '#C7CEFF', 'stroke-width': 8, 'stroke-dasharray': '62.5 62.5', opacity: 0.2 }),
    R(1.5, 1.5, W - 3, H - 3, 33, null, { stroke: '#8C97F5', 'stroke-width': 2, opacity: 0.7 }),
  );
  return out;
}
/** Constelación dibujada: estrellas unidas con líneas y su nombre en pequeño. pts en una caja de ~100. */
function constellation(x, y, s, [pts, edges], name, rot = 0) {
  return g({ transform: `translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${s})`, opacity: 0.62 }, [
    P(edges.map(([a, b]) => `M${pts[a][0]} ${pts[a][1]}L${pts[b][0]} ${pts[b][1]}`).join(''), null, stroke('#C9D4FF', 1.4 / s, { opacity: 0.55, 'stroke-dasharray': `${f(5 / s)} ${f(4 / s)}` })),
    P(pts.map((p, i) => (i % 3 === 0 ? sparkD(p[0], p[1], 6 / s) : circleD(p[0], p[1], 2.6 / s))).join(''), '#FFFFFF'),
    name ? italic(name[1], name[2], name[0], f(13 / s), { opacity: 0.85, transform: `rotate(${-rot} ${name[1]} ${name[2]})` }) : null,
  ]);
}
const CONSTEL = {
  gato: [[[10, 40], [18, 8], [34, 26], [58, 26], [74, 8], [82, 40], [66, 66], [26, 66], [38, 44], [54, 44]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0]]],
  corona: [[[6, 60], [0, 14], [26, 38], [46, 4], [66, 38], [92, 14], [86, 60]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]]],
  pez: [[[0, 30], [24, 10], [58, 12], [78, 30], [98, 12], [98, 50], [78, 30], [58, 50], [24, 52]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [3, 7], [7, 8], [8, 0]]],
  carro: [[[0, 10], [26, 18], [50, 30], [72, 28], [78, 56], [108, 60], [112, 30]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]],
};

// ───── bichos y cosas escondidas: cada uno es { still: lo que no se mueve, bob: clase de balanceo } ─────
function whale(K) {
  const I = '#132A6B';
  return [
    P('M-50 -2C-66 -8 -74 -22 -88 -24C-84 -12 -82 -3 -73 3C-82 8 -88 18 -90 28C-74 24 -62 14 -50 6Z', K.vert('#6FB6FF', '#2B55C9'), stroke(I, 2.6)),
    P('M-56 0C-56 -34 -10 -42 30 -31C53 -25 63 -8 61 6C59 24 30 34 -6 32C-36 30 -56 20 -56 0Z', K.vert('#7CC3FF', '#3566DB', '#2748B0'), stroke(I, 2.8)),
    P('M-44 16C-20 30 30 32 56 14C50 26 28 33 -6 32C-28 31 -40 24 -44 16Z', '#D6EEFF', { opacity: 0.9 }),
    P('M4 20C6 32 16 38 26 36C22 30 20 24 20 20Z', K.vert('#5AA5F5', '#2748B0'), stroke(I, 2.2)),
    eye(36, -6, 4.2), E(42, 3, 5, 3, '#FF8FB1', { opacity: 0.6 }),
    P('M44 10Q50 14 56 9', null, stroke(I, 2)),
    P('M-34 -18C-18 -30 8 -32 24 -27', null, stroke('#FFFFFF', 3, { opacity: 0.45 })),
    P(circleD(-20, -6, 1.6) + circleD(-6, -12, 1.2) + circleD(6, -2, 1.5) + circleD(-30, 4, 1.2), '#FFFFFF', { opacity: 0.9 }),
    P(sparkD(10, -52, 7) + sparkD(-2, -44, 4.5) + sparkD(22, -42, 4), '#FFFFFF'),
    P('M10 -34Q8 -40 10 -44', null, stroke('#BFE9FF', 2, { opacity: 0.8 })),
  ];
}
function sleepyMoon(K) {
  const I = '#7A5A12';
  return [
    C(0, 0, 46, K.glow('#FFE9A8', 0.32)),
    P('M10 -30A31 31 0 1 0 22 22A25 25 0 0 1 10 -30Z', K.vert('#FFF6CF', '#FFD98A'), stroke(I, 2.6)),
    P('M-14 -4Q-9 1 -4 -3', null, stroke(I, 2.4)), E(-12, 6, 5, 3, '#FF8FB1', { opacity: 0.6 }), P('M-6 9Q-2 12 2 8', null, stroke(I, 2)),
    P('M-2 -30C8 -44 26 -44 34 -30C24 -32 16 -28 10 -22Z', K.vert('#FF8FB1', '#E0489B'), stroke('#7A1548', 2.4)), C(36, -28, 5, '#FFFFFF', stroke('#7A1548', 2)),
    outlined(40, -2, 'z', 15, '#FFFFFF', '#3B2A7A', 3.5, { class: 'tb-zz' }), outlined(52, -16, 'z', 11, '#FFFFFF', '#3B2A7A', 3, { class: 'tb-zz tb-zz--b' }),
  ];
}
function jelly(K, col = '#C77DFF') {
  const I = ink(col, 0.4);
  return [
    C(0, 0, 34, K.glow(col, 0.3)),
    P('M-13 2Q-17 14 -12 26M-4 4Q-7 18 -2 30M5 4Q9 17 4 28M13 2Q18 13 13 24', null, stroke(tint(col, 0.35), 2.6, { opacity: 0.9 })),
    P('M-18 4A18 19 0 0 1 18 4Q9 9 0 5Q-9 9 -18 4Z', K.vert(tint(col, 0.5), col), stroke(I, 2.4)),
    E(-7, -8, 5, 3, '#FFFFFF', { opacity: 0.6, transform: 'rotate(-30 -7 -8)' }),
    eye(-6, -2, 2.6), eye(6, -2, 2.6),
  ];
}
function treasure(K) {
  const rnd = rng('tesoro-gran-viaje');
  return [
    P('M-74 -40Q-56 -54 -40 -40T-8 -44', null, stroke('#FF6B6B', 3, { 'stroke-dasharray': '2 9', opacity: 0.9 })),
    P('M-91 -41L-77 -27M-77 -41L-91 -27', null, stroke('#7A1020', 7)), P('M-91 -41L-77 -27M-77 -41L-91 -27', null, stroke('#FF6B6B', 3.6)),
    P(rockD(rnd, 0, 22, 48, 9, 0.16), K.vert('#9A8FD0', '#5A4E9E'), stroke('#2A2160', 2.8)),
    P(circleD(-24, 28, 6) + circleD(22, 36, 4) + circleD(30, 18, 3), '#5A4E9E', { opacity: 0.8 }),
    nest(chestEl('gold', { size: null, open: true }), -32, -44, 64, 57.6),
    P(sparkD(30, -40, 7) + sparkD(-32, -30, 5), '#FFFFFF'),
  ];
}
function ufoCamp() {
  return [nest(ufoEl({ size: null, animated: false, color: '#8B5CF6' }), -56, -50, 112, 101.8)];
}
function asteroidField(K) {
  const rnd = rng('asteroides-gran-viaje'), out = [];
  const ROCKS = [[-62, -30, 24], [-8, -50, 17], [44, -34, 27], [78, 12, 15], [-84, 22, 14], [-30, 20, 34], [36, 34, 21], [-2, 58, 13], [72, 54, 10], [-70, 60, 10]];
  for (const [x, y, r] of ROCKS) {
    const col = rnd.pick(['#9A8FD0', '#8D99C4', '#B49BD8']);
    out.push(P(rockD(rnd, x, y, r, 8, 0.2), K.vert(tint(col, 0.25), shade(col, 0.35)), stroke('#2A2160', 2.6)), P(circleD(x + r * 0.2, y + r * 0.2, r * 0.2) + circleD(x - r * 0.3, y + r * 0.3, r * 0.12), '#2A2160', { opacity: 0.3 }), E(x - r * 0.3, y - r * 0.36, r * 0.3, r * 0.14, '#FFFFFF', { opacity: 0.5 }));
  }
  return [
    C(0, 0, 120, K.glow('#9A8FD0', 0.24)), out,
    P('M-30 -6V-46', null, stroke('#2A2160', 5)), P('M-30 -6V-46', null, stroke('#FFFFFF', 2.4)), P('M-30 -46L-4 -38L-30 -29Z', '#FF5B8A', stroke('#7A1548', 2.2)),   // alguien ya ha estado aquí
    P(sparkD(-90, -58, 8) + sparkD(96, -40, 6) + sparkD(60, 78, 5), '#FFFFFF'),
  ];
}
function compass(K) {
  const pt = (rot, len, w, a, b) => g({ transform: `rotate(${rot})` }, [P(`M0 ${-len}L${w} 0L0 0Z`, a), P(`M0 ${-len}L${-w} 0L0 0Z`, b), P(`M0 ${-len}L${w} 0L0 0L${-w} 0Z`, null, stroke('#4A3410', 1.6))]);
  let ticks = ''; for (let i = 0; i < 32; i++) { const [x1, y1] = polar(0, 0, 44, i * 11.25), [x2, y2] = polar(0, 0, i % 4 ? 48 : 51, i * 11.25); ticks += `M${x1} ${y1}L${x2} ${y2}`; }
  return [
    C(0, 0, 56, '#0B0E33', { opacity: 0.55 }),
    C(0, 0, 54, null, stroke('#FFD98A', 2, { opacity: 0.85 })), C(0, 0, 41, null, stroke('#FFD98A', 1.4, { opacity: 0.7 })),
    P(ticks, null, stroke('#FFD98A', 1.4, { opacity: 0.8 })),
    [45, 135, 225, 315].map((r) => pt(r, 30, 7, '#E7B24A', '#9A6A1A')), [90, 180, 270].map((r) => pt(r, 44, 9.5, '#FFF3C4', '#D89B2B')), pt(0, 50, 10.5, '#FF8FA3', '#D93B5E'),
    C(0, 0, 6, K.gold(), stroke('#4A3410', 1.8)), P(starD(0, -66, 9, 4.2, 5), K.gold(), stroke('#4A3410', 1.6)),
  ];
}
// box: la caja del dibujo en sus propias unidades [x0, y0, x1, y1] (para comprobar que no pisa el sendero)
const LANDMARKS = [
  { make: (K) => whale(K), name: 'La Ballena Viajera', s: 1.5, home: [92, 250, 0.8], bob: 'tb-bob tb-bob--slow', box: [-90, -56, 62, 38] },
  { make: (K) => treasure(K), name: 'Isla del Tesoro', s: 1.45, home: [1408, 770, 0.84], bob: 'tb-bob tb-bob--slow', box: [-94, -52, 50, 70] },
  { make: (K) => asteroidField(K), name: 'Campo de Asteroides', s: 1.25, home: null, bob: 'tb-bob tb-bob--slow', box: [-100, -66, 104, 84] },
  { make: () => ufoCamp(), name: 'Aquí hay marcianos', s: 1.5, home: [1408, 80, 0.9], bob: 'tb-bob', box: [-56, -50, 56, 52] },
];
/**
 * Sitio de un paraje grande junto a un ancla sin estación: se aleja de la casilla y, si hace falta, encoge, hasta que ni
 * su dibujo ni su rótulo tocan ninguna casilla ni se salen del mapa. Devuelve { x, y, s, label: {x, y} }.
 */
function landmarkSpot(L, lm, sp, taken) {
  const k = L.k, c = sp.cell, dx = sp.x - c.x, dy = sp.y - c.y, m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m, fs = 19 * k, lw = textW(lm.name, fs) * 1.04 + 16;
  let best = null;
  for (const s of [lm.s, lm.s * 0.88, lm.s * 0.76, lm.s * 0.66, lm.s * 0.56]) {
    for (const more of [0, 24, 48, 76, 104, 136]) {
      const x = c.x + ux * (m + more * k), y = c.y + uy * (m + more * k), [bx0, by0, bx1, by1] = lm.box.map((v) => v * s * k);
      const art = { x0: x + bx0, y0: y + by0, x1: x + bx1, y1: y + by1 };
      for (const below of [uy >= 0, uy < 0]) {     // el rótulo, al lado contrario de la casilla si se puede
        const ly = below ? art.y1 + fs * 0.95 : art.y0 - fs * 0.5, lb = boxAt((art.x0 + art.x1) / 2, ly - fs * 0.32, lw, fs * 1.25);
        let cost = (lm.s - s) * 90 + more * 0.12 + (outside(art, L, 14) + outside(lb, L, 14)) * 40;
        for (const o of L.cells) cost += (circleHit(art, o.x, o.y, o.r + 10 * k) + circleHit(lb, o.x, o.y, o.r + 6 * k)) * 12;
        for (const st of L.stations) cost += (circleHit(art, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size) + 8) + circleHit(lb, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size))) * 10 + (boxHit(art, st.label.box) + boxHit(lb, st.label.box)) * 0.3;
        for (const t of taken) cost += boxHit(art, t) * 0.2 + boxHit(lb, t) * 0.4;
        if (!best || cost < best.cost - 1e-6) best = { x, y, s, cost, art, lb, label: { x: (art.x0 + art.x1) / 2, y: ly } };
      }
    }
  }
  taken.push(best.art, best.lb);
  return best;
}
/** Decoración: { fixed: va al lienzo fijo, live: se balancea en el lienzo vivo }. Los grandes se mudan a los parajes libres. */
function decor(K, L) {
  const { place, k } = L, fixed = [], live = [];
  const at = (x, y, nodes, s = 1, cls = null) => { const [px, py] = place(x, y); return g({ transform: tr(px, py, s * k) }, [cls ? g({ class: cls }, nodes) : nodes]); };
  const co = (name, x, y, s, label, rot = 0) => { const [px, py] = place(x, y); return constellation(px, py, s, CONSTEL[name], label, rot); };
  /** ¿Cabe algo de radio r en (x, y) sin tocar casillas, planetas ni parajes? (los adornos pequeños que estorban no se pintan) */
  const taken = [];
  const clear = (x, y, r) => L.cells.every((c) => Math.hypot(c.x - x, c.y - y) > c.r + r) && L.stations.every((st) => Math.hypot(st.planet.x - x, st.planet.y - y) > bodyR(st.pack, st.planet.size) + r * 0.7 && !boxHit(boxAt(x, y, r * 2, r * 2), st.label.box)) && taken.every((t) => !boxHit(boxAt(x, y, r * 2, r * 2), t));
  fixed.push(co('gato', 470, 30, 0.6, ['El Gato', 46, 92]), co('corona', 990, 26, 0.56, ['La Corona', 46, 92]), co('pez', 450, 1002, 0.6, ['El Pez', 49, 80]), co('carro', 990, 1004, 0.56, ['El Carro', 56, 84]));
  // los personajes grandes: en su rincón o, si hay parajes sin planeta (partidas a 3 y 4), allí y a lo grande, con su nombre
  const spares = [...(L.spares ?? [])];
  LANDMARKS.forEach((lm, i) => {
    const sp = spares.length && (lm.home == null || i < 3 || spares.length > 1) ? spares.shift() : null;
    if (sp) {
      const spot = landmarkSpot(L, lm, sp, taken);
      live.push(g({ transform: tr(spot.x, spot.y, spot.s * k), class: 'tb-landmark' }, [lm.bob ? g({ class: lm.bob }, lm.make(K)) : lm.make(K)]));
      live.push(outlined(spot.label.x, spot.label.y, lm.name, 19 * k, '#E4E8FF', '#141A5C', 5, { 'font-family': FONT_BODY, 'font-style': 'italic', 'font-weight': 800 }));
    } else if (lm.home) { const [hx, hy] = place(lm.home[0], lm.home[1]); if (clear(hx, hy, 52 * lm.home[2] * k)) live.push(at(lm.home[0], lm.home[1], lm.make(K), lm.home[2], lm.bob)); }
  });
  { // la luna dormilona y el rótulo de su nebulosa: donde no haya casillas
    const [nx, ny] = place(904, 792);
    if (clear(nx, ny, 50 * k)) {
      live.push(at(904, 792, sleepyMoon(K), 1.25, 'tb-bob tb-bob--slow'));
      const fits = (dy) => L.cells.every((c) => circleHit(boxAt(nx, ny + dy * k - 5 * k, 200 * k, 24 * k), c.x, c.y, c.r) === 0), dy = [-68, 82].find(fits);
      if (dy != null) fixed.push(italic(nx, ny + dy * k, 'Nebulosa de Algodón', 14 * k, { 'letter-spacing': 1.5, opacity: 0.55 }));
    }
  }
  fixed.push(at(100, 986, compass(K), 0.82));
  for (const [x, y, col, s, cls] of [[78, 760, '#FF8FD0', 1, 'tb-bob'], [1426, 330, '#7CF5C4', 0.86, 'tb-bob tb-bob--b']]) { const [jx, jy] = place(x, y); if (clear(jx, jy, 30 * k)) live.push(at(x, y, jelly(K, col), s, cls)); }
  const [sx0, sy] = place(1396, 1026), sx = Math.min(sx0, L.W - 84);
  fixed.push(g({ transform: tr(sx, sy), opacity: 0.75 }, [   // escala del mapa
    P('M-56 0H56M-56 -6V6M-28 -4V4M0 -6V6M28 -4V4M56 -6V6', null, stroke('#C9D4FF', 1.8)), P('M-56 -3h28v6h-28ZM0 -3h28v6h-28Z', '#C9D4FF'),
    italic(0, 24, '1 salto = 1 casilla', 13),
  ]));
  // destellos y estrellas fugaces
  const rnd = rng('destellos-gran-viaje');
  for (let i = 0; i < 7; i++) (i < 4 ? live : fixed).push(spark(rnd.r(60, L.W - 60), rnd.r(50, L.H - 50), rnd.r(6, 10), i % 3 === 0 ? '#FFE9A8' : '#FFFFFF', i < 4 ? { class: `tga-twinkle tga-d${i % 5 + 1}` } : { opacity: 0.8 }));
  const shoot = K.memo('shoot', () => K.d.lin([[0, '#FFFFFF', 1], [1, '#FFFFFF', 0]], 1, 0, 0, 0));
  live.push(g({ class: 'tb-shoot' }, [P('M0 0L-70 26', null, stroke(shoot, 3)), spark(0, 0, 6, '#FFFFFF')]));
  // un cohete pequeño cruza el mapa de vez en cuando
  live.push(g({ class: 'tb-fly' }, [g({ transform: `${tr(...place(430, 930))} rotate(62)` }, [nest(rocketEl({ size: null, animated: false }), -24, -29, 48, 57.6)])]));
  return { fixed, live };
}

// ═════════════════════════ Sendero y pasarelas (lienzo fijo) ═════════════════════════
function trail(K, L) {
  const w = L.r.cell * 2 + 14, out = [];
  const band = (dd, width, edge, fill, dots, glow) => [
    P(dd, null, stroke(NIGHT, width + 22, { opacity: 0.45 })),
    P(dd, null, stroke(glow, width + 34, { opacity: 0.12 })),
    P(dd, null, stroke(edge, width + 9)),
    P(dd, null, stroke(fill, width)),
    P(dd, null, stroke('#FFFFFF', width - 26, { opacity: 0.07 })),
    P(dd, null, stroke(dots, 3.4, { 'stroke-dasharray': '0.1 14', opacity: 0.8 })),
  ];
  for (const a of L.arms) {
    const gate = L.cells[a.gate], dd = smooth([[gate.x, gate.y], ...a.pts.slice(1), [L.cx, L.cy]]);
    out.push(g({ class: 'tb-arm' }, band(dd, L.r.arm * 2 + 12, '#FFD23F', '#4B2A80', '#FFE39C', '#FFB347')));
    // galones dorados: por aquí se va a la Gran Estrella
    const cs = L.cells.filter((c) => c.arm === L.arms.indexOf(a));
    let chev = '';
    for (let i = 0; i < cs.length - 1; i++) {
      const p = cs[i], q = cs[i + 1], mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, an = Math.atan2(q.y - p.y, q.x - p.x), c = Math.cos(an), s = Math.sin(an);
      const pt = (u, v) => `${f(mx + u * c - v * s)} ${f(my + u * s + v * c)}`;
      chev += `M${pt(-9, -13)}L${pt(4, 0)}L${pt(-9, 13)}`;
    }
    out.push(P(chev, null, stroke('#3B1E66', 9)), P(chev, null, stroke('#FFE066', 4.6)));
  }
  out.push(g({ class: 'tb-loop' }, band(poly(L.loopPts, true), w, '#B7C4FF', '#3A46C2', '#DCE4FF', '#7B8CFF')));
  return out;
}
/** Polvo de galaxia alrededor de la Gran Estrella: dos brazos de adorno entre las pasarelas. */
function galaxy(K, L) {
  const { cx, cy } = L, rnd = rng('galaxia-gran-viaje'), out = [];
  out.push(C(cx, cy, 330, K.glow('#FFB347', 0.2)));
  for (const a of L.arms) {
    const pts = a.pts.slice(4).map(([x, y]) => [cx - (y - cy) * 0.84, cy + (x - cx) * 0.84]), dd = smooth(pts);
    out.push(P(dd, null, stroke('#8FB8FF', 70, { opacity: 0.07 })), P(dd, null, stroke('#D8C2FF', 28, { opacity: 0.09 })));
    let dust = '';
    for (const p of pts) for (let i = 0; i < 4; i++) dust += `M${f(p[0] + rnd.r(-32, 32))} ${f(p[1] + rnd.r(-32, 32))}h0`;
    out.push(P(dust, null, { stroke: '#DCE6FF', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0.7 }));
  }
  return out;
}
/** Bandeja del dado: aro dorado con fondo de terciopelo. */
function trayNodes(K, r) {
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
function gateNodes(K, hw, deg) {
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
function gateSign(K, n) {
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
const RE = 74;      // radio de la esfera
function flamesD(n, r0, r1, twist) {
  let dd = '';
  const p = (a, r) => `${f(Math.cos(a * RAD) * r)} ${f(Math.sin(a * RAD) * r)}`;
  for (let i = 0; i < n; i++) { const a0 = (i / n) * 360, a1 = a0 + 360 / n, am = a0 + 180 / n + twist; dd += `${i ? 'L' : 'M'}${p(a0, r0)}Q${p(a0 + 90 / n, r0 * 1.04)} ${p(am, r1)}Q${p(a1 - 60 / n, r0 * 1.1)} ${p(a1, r0)}`; }
  return dd + 'Z';
}
/**
 * La Gran Estrella: un sol con corona de llamas, rayos cortos que giran despacio y su cinta dorada.
 * Devuelve { halo: luz fija, rays: rayos que giran (por debajo de las casillas), body: la esfera con su cara }.
 */
function greatStar(K, { ribbonSize = 21, name = true } = {}) {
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
      name ? ribbon(K, 0, RE * 1.5, 'Gran Estrella', '#E08A00', ribbonSize, { textFill: '#FFF8DC' }) : null,
    ],
  };
}
/** La Gran Estrella como <svg> suelto (para la leyenda, la ceremonia final o la sala de espera). */
export function greatStarEl({ size = 160, animated = true, name = false, title = 'La Gran Estrella' } = {}) {
  const d = defs(), s = root(name ? '-150 -150 300 300' : '-150 -150 300 300', { size, title, cls: `tb-gstar${animated ? '' : ' tb-still'}` });
  const st = greatStar(kit(d), { name });
  s.appendChild(d.el);
  s.appendChild(g(null, [st.halo, st.rays, st.body]));
  return s;
}

// ═════════════════════════ Estaciones: el planeta pegado a su plataforma ═════════════════════════
function moon(K, x, y, r, color, base) {
  const I = ink(color, 0.45);
  return g({ transform: tr(x, y) }, [
    C(0, 0, r, K.ball(color), stroke(I, 2.2)),
    P(circleD(-r * 0.3, r * 0.2, r * 0.22) + circleD(r * 0.34, -r * 0.24, r * 0.15) + circleD(r * 0.18, r * 0.46, r * 0.11), shade(color, 0.22), { opacity: 0.8 }),
    E(-r * 0.36, -r * 0.44, r * 0.26, r * 0.13, '#FFFFFF', { opacity: 0.6, transform: `rotate(-30 ${f(-r * 0.36)} ${f(-r * 0.44)})` }),
    base ? g({ transform: `translate(0 ${f(-r * 0.92)})` }, [   // base lunar: cúpula con antena
      P(`M${f(-r * 0.52)} 2A${f(r * 0.52)} ${f(r * 0.56)} 0 0 1 ${f(r * 0.52)} 2Z`, '#BFEFFF', { ...stroke('#1D3A6B', 2), 'fill-opacity': 0.9 }),
      R(-r * 0.62, 0, r * 1.24, r * 0.2, r * 0.1, '#E8ECFF', stroke('#1D3A6B', 1.8)),
      P(`M${f(r * 0.3)} ${f(-r * 0.4)}V${f(-r * 0.95)}`, null, stroke('#1D3A6B', 1.8)), C(r * 0.3, -r * 1.02, r * 0.11, '#FF5B77'),
    ]) : null,
  ]);
}
/**
 * Escenario de una estación (KF pinta en el lienzo fijo, K en el vivo y KT en el de juego).
 * { fixed: halo y haz de luz hasta la plataforma · live: el planeta con cara y su luna · label: la cinta con su nombre y su marca }
 * La cinta va en el lienzo de juego, por encima de las fichas, en el sitio que eligió labelSpot().
 */
function stationScene(KF, K, st, L, KT = K) {
  const pack = st.pack, [c0, c1, c2] = pack.colors, rnd = rng(`escena:${pack.id}`), k = L.k;
  const { x: px, y: py, size } = st.planet, R0 = bodyR(pack, size);
  const dx = st.x - px, dy = st.y - py, m = Math.hypot(dx, dy), ux = dx / m, uy = dy / m, nx = -uy, ny = ux;
  // haz de luz del planeta a su plataforma
  const w0 = R0 * 0.5, w1 = st.r * 1.16;
  const beam = P(`M${f(px + nx * w0)} ${f(py + ny * w0)}L${f(st.x + nx * w1)} ${f(st.y + ny * w1)}A${f(w1)} ${f(w1)} 0 0 0 ${f(st.x - nx * w1)} ${f(st.y - ny * w1)}L${f(px - nx * w0)} ${f(py - ny * w0)}Z`,
    KF.d.lin([[0, tint(c0, 0.4), 0], [0.55, tint(c0, 0.4), 0.5], [1, tint(c0, 0.6), 0.75]], f(px), f(py), f(st.x), f(st.y), true));
  // la luna va al lado contrario de la plataforma
  const far = (deg, dist) => [Math.cos(Math.atan2(-uy, -ux) + deg * RAD) * dist, Math.sin(Math.atan2(-uy, -ux) + deg * RAD) * dist];
  const [mx, my] = far(rnd.r(-62, -40), R0 + 34 * k);
  return {
    fixed: [
      C(px, py, R0 * 1.9, KF.glow(c0, 0.38)),
      beam,
      C(st.x, st.y, st.r * 1.5, KF.glow(tint(c0, 0.3), 0.55)),
    ],
    live: g({ class: 'tb-station', 'data-pack': pack.id, transform: tr(px, py) }, [
      moon(K, mx, my, 15 * k, tint(c2, 0.2), true),
      g({ class: 'tb-station__still' }, [usePlanet(pack, size, true)]),
      g({ class: 'tb-station__planet' }),
    ]),
    label: ribbon(KT, st.label.x, st.label.y, shortName(pack), lum(c1) > 0.62 ? shade(c1, 0.35) : c1, st.label.fs, { mark: sealMark(KT, pack, st.label.fs * 0.46) }),
  };
}

// ═════════════════════════ El tablero ═════════════════════════
const LETTERS = 'ABCDEF';
const ringHit = (x, y, r, ox, oy, or) => Math.max(0, r + or - Math.hypot(x - ox, y - oy));
/**
 * Pistas de una tirada. options = reachable(), en el orden en que se ofrecen (la primera es la «A»). Devuelve { under, over }:
 *   under (va bajo las fichas): un velo que apaga el mapa menos los destinos, y la ruta dorada de puntos hasta cada uno
 *   over  (va sobre las fichas): en cada destino, halo dorado, aro blanco grueso y una chapa con su letra (A, B, C…)
 *         que lo señala desde el lado más despejado: nunca encima de la cinta de un planeta ni de la ficha que juega
 * @param {{K?:object, avoid?:Array<{x0,y0,x1,y1}>}} o  K: caja de pinturas del lienzo · avoid: cajas que las chapas no deben tapar
 */
export function hintNodes(spec, from, options, { K = null, avoid = [] } = {}) {
  const under = [], over = [], k = spec.k, many = options.length > 1, cs = options.map((o) => spec.cells[o.id]);
  // el foco de cada destino: un agujero en el velo, sin pisar el del vecino
  const hole = cs.map((c) => c.r + (c.star ? 30 : 13) * k);
  cs.forEach((c, i) => cs.forEach((o, j) => { if (j <= i) return; const cut = (hole[i] + hole[j] - Math.hypot(c.x - o.x, c.y - o.y) + 3) / 2; if (cut > 0) { hole[i] -= cut; hole[j] -= cut; } }));
  let veil = `M34 0H${f(spec.W - 34)}a34 34 0 0 1 34 34V${f(spec.H - 34)}a34 34 0 0 1 -34 34H34a34 34 0 0 1 -34 -34V34a34 34 0 0 1 34 -34Z`;
  cs.forEach((c, i) => { veil += circleD(c.x, c.y, hole[i]); });
  const mates = cs.filter((c) => c.kind === 'worm').map((c) => spec.cells[c.mate]).filter((m) => cs.every((c, i) => Math.hypot(c.x - m.x, c.y - m.y) > hole[i] + m.r + 12 * k));
  for (const m of mates) veil += circleD(m.x, m.y, m.r + 9 * k);
  under.push(P(veil, '#03041A', { 'fill-rule': 'evenodd', class: 'tb-veil' }));
  for (const o of options) {
    const pts = [from, ...o.path].map((id) => [spec.cells[id].x, spec.cells[id].y]), dd = smooth(pts);
    under.push(P(dd, null, stroke('#FFE066', 26, { opacity: 0.2 })), P(dd, null, stroke('#4A2E00', 15, { 'stroke-dasharray': '0.1 22' })), P(dd, null, stroke('#FFE066', 10, { 'stroke-dasharray': '0.1 22', class: 'tb-march' })));
    const c = spec.cells[o.id];
    if (c.kind === 'worm') {   // el remolino enseña a dónde lleva
      const m = spec.cells[c.mate];
      under.push(P(tunnelD(spec, c, m), null, stroke(WORM_COLORS[c.pair][0], 7, { 'stroke-dasharray': '0.1 17', opacity: 0.9, class: 'tb-march' })), C(m.x, m.y, m.r + 9 * k, null, stroke(WORM_COLORS[c.pair][0], 5, { 'stroke-dasharray': '7 9', class: 'tb-blink' })));
    }
  }
  const pins = [], [tx, ty] = spec.place(606, 322);
  options.forEach((o, i) => {
    const c = cs[i], R = hole[i], pr = 25 * k, dist = R + pr + 17 * k, prev = spec.cells[o.path[o.path.length - 2] ?? from];
    // la chapa prueba ocho lados y se queda con el que menos tapa
    let best = null;
    for (const [n, deg] of [0, 180, 270, 90, 315, 45, 225, 135].entries()) {
      const x = c.x + Math.sin(deg * RAD) * dist, y = c.y - Math.cos(deg * RAD) * dist, b = boxAt(x, y, pr * 2 + 8, pr * 2 + 8);
      let cost = n * 0.7 + outside(boxAt(x, y, pr * 2 + 26 * k, pr * 2 + 26 * k), spec, 6) * 40;
      for (const st of spec.stations) cost += boxHit(b, st.label.box) * 0.05 + ringHit(x, y, pr, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size) * 0.8) * 0.25;
      for (const a of avoid) cost += boxHit(b, a) * 0.03;
      cs.forEach((o2, j) => { if (j !== i) cost += ringHit(x, y, pr + 6, o2.x, o2.y, hole[j]) * 3; });
      for (const p of pins) cost += ringHit(x, y, pr + 6, p.x, p.y, pr) * 3;
      for (const o2 of spec.cells) if (o2 !== c) cost += ringHit(x, y, pr, o2.x, o2.y, o2.r) * (o2 === prev ? 0.9 : o2.star ? 0.5 : 0.22);
      cost += ringHit(x, y, pr, tx, ty, 74 * k) * 0.5;
      if (!best || cost < best.cost) best = { x, y, deg, cost };
    }
    pins.push(best);
    const steps = `${o.path.length} ${o.path.length === 1 ? 'paso' : 'pasos'}`, halo = K?.memo(`halo${Math.round(R)}`, () => K.d.rad([[0, '#FFD23F', 0], [f(R / (R + 40 * k) - 0.03), '#FFD23F', 0], [f(R / (R + 40 * k)), '#FFE680', 0.95], [1, '#FFB020', 0]], 0.5, 0.5, 0.5));
    over.push(g({ transform: tr(c.x, c.y), class: 'tb-target', 'data-target': o.id, role: 'button', tabindex: 0, 'aria-label': `${many ? `Opción ${LETTERS[i]}: ` : ''}ir a ${cellName(c)} (${steps})` }, [
      halo ? C(0, 0, R + 40 * k, halo) : null,
      C(0, 0, R + 17 * k, null, stroke('#FFE066', 5, { class: 'tb-ping' })),
      C(0, 0, R, null, stroke('#2A1A00', 16, { opacity: 0.75 })),
      C(0, 0, R, null, stroke('#FFFFFF', 9, { class: 'tb-target__ring' })),
      C(0, 0, R + 7.5, null, stroke('#FFD23F', 4)),
      C(0, 0, R + 10, '#FFFFFF', { opacity: 0.001 }),
      g({ transform: `rotate(${best.deg})`, class: 'tb-pin' }, [g({ class: 'tb-bounce' }, [
        P(`M${f(-17 * k)} ${f(-dist + pr * 0.4)}L0 ${f(-R - 4)}L${f(17 * k)} ${f(-dist + pr * 0.4)}Z`, '#FFD23F', stroke('#3B2500', 3.4)),
        g({ transform: `translate(0 ${f(-dist)}) rotate(${-best.deg})` }, [
          C(0, 2.5 * k, pr, '#3B2500', { opacity: 0.55 }), C(0, 0, pr, '#FFD23F', stroke('#3B2500', 3.4)), C(0, 0, pr - 5.5 * k, '#FFFBE0'),
          many ? text(0, pr * 0.37, LETTERS[i], pr * 1.12, '#4A2E00', { 'font-weight': 700 }) : P(starD(0, 0, pr * 0.62, pr * 0.28, 5), '#E08A00', stroke('#7A4B00', 1.6)),
        ]),
      ])]),
    ]));
  });
  return { under, over };
}
/** Arco del túnel entre dos remolinos (se comba hacia fuera del mapa). */
function tunnelD(L, A, B) {
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, dx = mx - L.cx, dy = my - L.cy, m = Math.hypot(dx, dy) || 1, bow = 250 * L.k;
  return `M${f(A.x)} ${f(A.y)}Q${f(mx + dx / m * bow)} ${f(my + dy / m * bow)} ${f(B.x)} ${f(B.y)}`;
}

/**
 * El tablero de una partida.
 * Son tres lienzos SVG apilados con el mismo viewBox: el FIJO (cielo, sendero, casillas: no se anima nunca, se pinta una
 * vez), el VIVO (lo poco que se mueve: la Gran Estrella, remolinos, planetas, bichos) y el de JUEGO (pistas, dado,
 * fichas, etiquetas, cintas de los planetas y efectos). Los métodos de movimiento devuelven promesas; con «menos
 * movimiento» van directos al resultado. Al salir de la pantalla hay que llamar a destroy().
 *
 * @param {object} spec   boardSpec()
 * @param {{title?:string}} o
 * @returns {HTMLDivElement & {
 *   spec, setTokens(players), place(o?), setTurn(i), setLit(from, options, onPick), clearLit(),
 *   move(i, path), warp(i), comet(i), roll(n), setDice(n|null), setGates(open), setLiveStation(packId|null),
 *   starArrive(i), burst(cellId, colors?), pointOf(cellId), pause(on), destroy(), onRoll }}
 */
export function boardEl(spec, { title = 'Tablero de El Gran Viaje' } = {}) {
  const L = spec, vb = `0 0 ${L.W} ${L.H}`, k = L.k;
  const canvas = (cls, t) => { const d = defs(), s = root(vb, { title: t, cls }); s.appendChild(d.el); return { s, K: kit(d) }; };
  const bg = canvas('tb-board__bg', title), live = canvas('tb-board__live'), top = canvas('tb-board__top');
  // el lienzo de juego lleva botones (casillas iluminadas y dado): los lectores de pantalla tienen que poder entrar
  top.s.removeAttribute('aria-hidden'); top.s.setAttribute('role', 'group'); top.s.setAttribute('aria-label', 'Mapa: casillas a las que puedes ir y dado');
  const el0 = h('div', { class: `tb-board${L.vertical ? ' tb-board--v' : ''}` }, [bg.s, live.s, top.s]);
  el0.style.setProperty('--tb-ratio', `${L.W} / ${L.H}`);
  const [tx, ty] = L.place(606, 322), tray = { x: tx, y: ty, r: 74 * k };
  const ac = new AbortController();
  let dead = false, spinTimer = 0;

  // ───── lienzo fijo ─────
  const dec = decor(bg.K, L), scenes = L.stations.map((st) => stationScene(bg.K, live.K, st, L, top.K)), sun = greatStar(live.K, { ribbonSize: 21 * k });
  const cellNode = (c) => {
    const nodes = c.kind === 'station' ? padCell(bg.K, c.pack, c.r) : c.kind === 'worm' ? wormCell(bg.K, c.pair, c.r).base : c.kind === 'comet' ? cometCell(bg.K, c.r) : c.kind === 'lumi' ? lumiCell(bg.K, c.r)
      : planetCell(bg.K, c.pack, c.r, { gold: c.arm != null });
    return g({ transform: tr(c.x, c.y), class: `tb-cell tb-cell--${c.kind}`, 'data-cell': c.id }, nodes);
  };
  bg.s.appendChild(g(null, [
    g({ class: 'tb-l-sky' }, sky(bg.K, L)),
    g({ class: 'tb-l-galaxy' }, galaxy(bg.K, L)),
    g({ class: 'tb-l-decor' }, dec.fixed),
    g({ class: 'tb-l-halos' }, [scenes.map((s) => s.fixed), g({ transform: tr(L.cx, L.cy) }, greatStar(bg.K, { name: false }).halo)]),
    trail(bg.K, L),
    g({ transform: tr(tray.x, tray.y) }, trayNodes(bg.K, tray.r)),
    g({ class: 'tb-l-cells' }, L.cells.filter((c) => !c.star).map(cellNode)),
  ]));

  // ───── lienzo vivo ─────
  const worms = L.cells.filter((c) => c.kind === 'worm').map((c) => { const w = wormCell(live.K, c.pair, c.r); return g({ transform: tr(c.x, c.y) }, [w.live, w.badge]); });
  const gates = L.arms.map((a) => {
    const deg = a.door.ang / RAD, hw = L.r.arm + 12 * k, gate = L.cells[a.gate], dd = smooth([[a.door.x, a.door.y], ...a.pts.filter((p) => Math.hypot(p[0] - gate.x, p[1] - gate.y) > Math.hypot(a.door.x - gate.x, a.door.y - gate.y) + 6), [L.cx, L.cy]]);
    return g({ class: 'tb-gate' }, [
      P(dd, null, stroke('#FFE680', L.r.arm * 2 + 30 * k, { class: 'tb-gate__way' })),
      g({ transform: `translate(${f(a.door.x)} ${f(a.door.y)}) rotate(${f(deg)})` }, gateNodes(live.K, hw, deg)),
      g({ transform: tr(a.door.sign.x, a.door.sign.y, k), class: 'tb-gate__sign' }, gateSign(live.K, L.packs.length)),
    ]);
  });
  const start = L.cells[START_ID];
  // primero lo quieto y después lo que se mueve: así el navegador no tiene que partir el lienzo en decenas de capas
  live.s.appendChild(g(null, [
    g({ class: 'tb-l-gates' }, gates),
    scenes.map((s) => s.live),
    g({ transform: tr(start.x, start.y) }, [startFlag(live.K, start.r)]),
    g({ transform: tr(L.cx, L.cy), class: 'tb-sun' }, [sun.rays, sun.body]),
    g({ class: 'tb-l-decor' }, dec.live),
    worms,
  ]));

  // ───── lienzo de juego ─────
  const layers = { under: g({ class: 'tb-l-under' }), hints: g({ class: 'tb-l-hints' }), tokens: g({ class: 'tb-l-tokens' }), tags: g({ class: 'tb-l-tags' }), names: g({ class: 'tb-l-names' }, scenes.map((s) => s.label)), targets: g({ class: 'tb-l-targets' }), fx: g({ class: 'tb-l-fx' }) };
  const die = diceNodes(top.K), dieWrap = g({ transform: tr(tray.x, tray.y - 6 * k, 1.02 * k), class: 'tb-l-dice' }, [g({ class: 'tb-dice__fly' }, [die.node])]);
  const trayBtn = g({ transform: tr(tray.x, tray.y), class: 'tb-tray', role: 'button', tabindex: -1, 'aria-label': 'Tirar el dado', 'aria-disabled': 'true' }, [
    C(0, 0, tray.r + 16, null, stroke('#FFE066', 5, { class: 'tb-ping tb-tray__ping' })),
    C(0, 0, tray.r + 6, '#FFFFFF', { opacity: 0.001 }),
  ]);
  top.s.appendChild(g(null, [layers.under, layers.hints, trayBtn, dieWrap, layers.tokens, layers.names, layers.tags, layers.targets, layers.fx]));
  die.set(1, { medal: false });

  let players = [], tokens = [], tags = [], turn = -1, onPick = null, moving = -1, spots = [], tagBoxes = [], choosing = false;
  const TS = L.vertical ? 1.14 : 1;                // las fichas, algo mayores en el mapa de pie
  // quien tiene el turno va grande y delante; las demás, más pequeñas (y encogen un poco más cuantas más comparten casilla)
  const SC_TURN = [1.22, 1.12, 1.06, 1, 0.96, 0.92], SC_REST = [0.84, 0.8, 0.76, 0.72, 0.68, 0.66];
  const animate = (node, frames, opts) => (calm() || dead ? Promise.resolve() : node.animate(frames, opts).finished.catch(() => {}));
  // lo que las etiquetas de las fichas no deben tapar: los carteles de las puertas y las cintas de los planetas
  const fixedBoxes = [...L.arms.map((a) => ({ box: boxAt(a.door.sign.x, a.door.sign.y, 100 * k, 46 * k), w: 1.5 })), ...L.stations.map((st) => ({ box: st.label.box, w: 1.3 }))];

  /** Sitio de cada ficha: sola, en el centro de su casilla; si la comparte, en fila (la del turno, mayor). */
  function tokenSpots() {
    const out = [], groups = new Map();
    players.forEach((p, i) => { if (i !== moving) (groups.get(p.cell) ?? groups.set(p.cell, []).get(p.cell)).push(i); });
    for (const [cell, list] of groups) {
      const c = L.cells[cell], n = list.length, ti = list.indexOf(turn);
      if (n === 1) { out[list[0]] = { x: c.x, y: c.y, sc: TS * (ti === 0 ? SC_TURN : SC_REST)[0] }; continue; }
      if (choosing && ti >= 0) {   // mientras se elige destino, las compañeras de casilla se recogen detrás de la que juega: no tapan las casillas vecinas
        const rest = list.filter((i) => i !== turn), m = rest.length, gap = m === 1 ? 0 : Math.min(46, 104 / (m - 1));
        out[turn] = { x: c.x, y: c.y, sc: TS * SC_TURN[0] };
        rest.forEach((i, j) => { out[i] = { x: c.x + ((j - (m - 1) / 2) * gap + (m === 1 ? 44 : 0)) * TS, y: c.y - 30 * TS, sc: TS * 0.6, hush: true, back: true }; });
        continue;
      }
      if (ti >= 0) { list.splice(ti, 1); list.splice(Math.floor(n / 2), 0, turn); }      // la que juega, en el centro de la fila
      const sc = list.map((i) => TS * (i === turn ? SC_TURN : SC_REST)[Math.min(5, n - 1)]);
      const wd = sc.map((s) => 94 * s), total = wd.reduce((a, b) => a + b, 0);
      let x = Math.min(L.W - total - 8, Math.max(8, c.x - total / 2));
      list.forEach((i, j) => { out[i] = { x: x + wd[j] / 2, y: c.y + (n > 2 && Math.abs(j - (n - 1) / 2) < 0.6 ? 9 : 0) * sc[j], sc: sc[j] }; x += wd[j]; });
    }
    if (moving >= 0) { const c = L.cells[players[moving].cell]; out[moving] = { x: c.x, y: c.y, sc: TS * (moving === turn ? SC_TURN[0] : SC_REST[0]) }; }
    return out;
  }
  const domeBox = (s) => ({ x0: s.x - 46 * s.sc, y0: s.y - 108 * s.sc, x1: s.x + 46 * s.sc, y1: s.y + 4 * s.sc });
  /**
   * Sitio de cada etiqueta: debajo de su ficha si cabe; si pisa otra ficha, otra etiqueta, el cartel de una puerta o la
   * cinta de un planeta, prueba más abajo, a los lados y encima, y se queda con el sitio que menos tapa.
   */
  function tagSpots(S) {
    const order = players.map((_, i) => i).sort((a, b) => (b === turn) - (a === turn) || S[a].y - S[b].y || S[a].x - S[b].x), domes = S.map(domeBox), done = [], out = [];
    for (const i of order) {
      if (S[i].hush) { out[i] = { x: S[i].x, y: S[i].y + 20, sc: 0.6, box: boxAt(S[i].x, S[i].y, 0, 0) }; continue; }
      const s = S[i], ls = TS * (i === turn ? 1 : 0.88), w = tags[i].w * ls, hh = 31 * ls, d = s.sc, y0 = 16 * d + hh / 2;
      const cands = i === moving ? [[0, y0]] : [[0, y0], [0, y0 + hh + 3], [46 * d + w / 2 + 4, -14 * d], [-46 * d - w / 2 - 4, -14 * d], [0, y0 + hh * 2 + 6], [0, -108 * d - hh / 2 - 4], [46 * d + w / 2 + 4, y0], [-46 * d - w / 2 - 4, y0]];
      let best = null;
      cands.forEach(([ox, oy], n) => {
        const b = boxAt(s.x + ox, s.y + oy, w, hh);
        let cost = n * 2.4 + outside(b, L, 6) * 6;
        domes.forEach((o, j) => { if (j !== i) cost += boxHit(b, o) / 60; });
        for (const o of done) cost += boxHit(b, o) / 28;
        for (const o of fixedBoxes) cost += boxHit(b, o.box) / 60 * o.w;
        if (!best || cost < best.cost) best = { x: s.x + ox, y: s.y + oy, sc: ls, cost, box: b };
      });
      done.push(best.box); out[i] = best;
    }
    return out;
  }
  const setT = (node, x, y, sc) => { node.style.transform = `translate(${f(x)}px, ${f(y)}px) scale(${f(sc * 100) / 100})`; };
  function place({ instant = false } = {}) {
    if (!tokens.length) return;
    spots = tokenSpots(); const T = tagSpots(spots); tagBoxes = T.map((t) => t.box);
    tokens.forEach((t, i) => { t.classList.toggle('is-instant', instant); tags[i].node.classList.toggle('is-instant', instant); tags[i].node.classList.toggle('is-hush', !!spots[i].hush); setT(t, spots[i].x, spots[i].y, spots[i].sc); setT(tags[i].node, T[i].x, T[i].y, T[i].sc); });
    if (instant) { void top.s.getBoundingClientRect(); tokens.forEach((t, i) => { t.classList.remove('is-instant'); tags[i].node.classList.remove('is-instant'); }); }
    // de atrás adelante: las de más abajo tapan a las de arriba, y la del turno queda encima
    const order = players.map((_, i) => i).sort((a, b) => (a === turn || a === moving) - (b === turn || b === moving) || !!spots[b].back - !!spots[a].back || spots[a].y - spots[b].y || a - b);
    if (order.some((i, n) => layers.tokens.children[n] !== tokens[i])) order.forEach((i) => { layers.tokens.appendChild(tokens[i]); layers.tags.appendChild(tags[i].node); });
  }
  /** Durante un viaje solo se recoloca la ficha que se mueve (y su etiqueta, debajo). */
  function placeOne(i) {
    const c = L.cells[players[i].cell], sc = TS * (i === turn ? SC_TURN[0] : SC_REST[0]), ls = TS * (i === turn ? 1 : 0.88);
    spots[i] = { x: c.x, y: c.y, sc };
    setT(tokens[i], c.x, c.y, sc); setT(tags[i].node, c.x, c.y + 16 * sc + 15.5 * ls, ls);
  }
  const xy = (id) => L.cells[id];
  const gone = (node, anim) => anim.finished.then(() => node.remove(), () => node.remove());
  function ring(x, y, color = '#FFE066', r = 34) {
    if (calm() || dead) return;
    const c = C(0, 0, r, null, stroke(color, 7)), w = g({ transform: tr(x, y) }, [c]);
    layers.fx.appendChild(w);
    gone(w, c.animate([{ transform: 'scale(0.6)', opacity: 0.95 }, { transform: 'scale(2.4)', opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.2,.8,.3,1)' }));
  }
  function burst(x, y, colors = ['#FFE066', '#FFFFFF', '#FF7AD9', '#35E6D2'], n = 14, dist = 120) {
    if (calm() || dead) return;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + Math.random() * 0.4, dd = dist * (0.55 + Math.random() * 0.6), s = spark(0, 0, 9 + Math.random() * 9, colors[i % colors.length]), w = g({ transform: tr(x, y) }, [s]);
      layers.fx.appendChild(w);
      gone(w, s.animate([{ transform: 'translate(0, 0) scale(0.3) rotate(0deg)', opacity: 1 }, { transform: `translate(${f(Math.cos(a) * dd)}px, ${f(Math.sin(a) * dd)}px) scale(1) rotate(${Math.round(Math.random() * 240 - 120)}deg)`, opacity: 0 }], { duration: 700 + Math.random() * 400, easing: 'cubic-bezier(.1,.7,.3,1)' }));
    }
  }
  /** La casilla se «hunde» un momento cuando la ficha cae encima: una sombra y un aro en el lienzo de juego (el fijo no se toca). */
  function press(id) {
    if (calm() || dead) return;
    const c = L.cells[id], d = g(null, [C(0, 0, c.r, NIGHT), C(0, 0, c.r * 0.86, null, stroke('#FFFFFF', 3, { opacity: 0.6 }))]), w = g({ transform: tr(c.x, c.y) }, [d]);
    layers.under.appendChild(w);
    gone(w, d.animate([{ opacity: 0, transform: 'scale(1.04)' }, { opacity: 0.5, transform: 'scale(0.9)', offset: 0.35 }, { opacity: 0, transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' }));
  }
  const parts = (i) => ({ body: tokens[i].querySelector('.tb-tk'), hop: tokens[i].querySelector('.tb-tk__hop'), shadow: tokens[i].querySelector('.tb-tk__shadow') });
  const refit = () => { if (dead || !tags.length || !top.s.isConnected) return; tags.forEach((t) => t.fit()); place({ instant: true }); };

  Object.assign(el0, {
    spec, layers, tray,
    /** Callback del dado del tablero: se llama al pulsar la bandeja cuando está activa (setDice(null)). */
    onRoll: null,
    /** Crea las fichas. players: [{ name, avatar, color, shape, cell }] (el tablero lee y escribe `cell`). */
    setTokens(list) {
      players = list;
      tokens = players.map((p, i) => g({ class: 'tb-token', 'data-player': i }, [tokenNodes(top.K, p, { label: false })]));
      tags = players.map((p, i) => { const t = tagNodes(p); t.node = g({ class: 'tb-tag', 'data-player': i }, [t.node]); return t; });
      layers.tokens.replaceChildren(...tokens); layers.tags.replaceChildren(...tags.map((t) => t.node));
      tags.forEach((t) => t.fit());
      place({ instant: true });
      document.fonts?.ready?.then(refit);          // con la fuente ya cargada, las etiquetas se miden otra vez
      return el0;
    },
    place,
    /** Marca de quién es el turno (su ficha crece, se enciende su peana de luz y pasa delante). */
    setTurn(i) { turn = i; tokens.forEach((t, j) => { t.classList.toggle('is-turn', j === i); tags[j].node.classList.toggle('is-turn', j === i); }); place(); return el0; },
    /**
     * Ilumina las casillas a las que se puede ir (el resto del mapa se apaga) y avisa con pick(id) cuando se elige una
     * (clic, toque o Intro). Las opciones llevan letra en el orden recibido: la primera es la «A».
     */
    setLit(from, options, pick) {
      onPick = pick; choosing = true; place();
      const hn = hintNodes(L, from, options, { K: top.K, avoid: turn >= 0 && spots[turn] ? [domeBox(spots[turn]), tagBoxes[turn]] : [] });
      layers.hints.replaceChildren(...hn.under); layers.targets.replaceChildren(...hn.over);
      top.s.classList.add('is-choosing'); el0.classList.add('is-choosing');
      return el0;
    },
    clearLit() { onPick = null; layers.hints.replaceChildren(); layers.targets.replaceChildren(); top.s.classList.remove('is-choosing'); el0.classList.remove('is-choosing'); if (choosing) { choosing = false; place(); } return el0; },
    /** Resalta el destino `id` (o ninguno): el botón de fuera y la casilla del mapa se encienden a la vez. */
    setHot(id) { layers.targets.querySelectorAll('.tb-target').forEach((t) => t.classList.toggle('is-hot', +t.dataset.target === id)); return el0; },
    /** Mueve la ficha i por las casillas de `path`, saltando de una en una (cada salto empieza cuando acaba el anterior). */
    async move(i, path, { ms = 340 } = {}) {
      const p = players[i], { hop, shadow } = parts(i), quick = calm();
      moving = i; place();
      for (const id of path) {
        if (dead) return;
        p.cell = id; placeOne(i);
        if (quick) await wait(60);
        else {
          animate(shadow, [{ transform: 'scale(1)', opacity: 0.55 }, { transform: 'scale(0.6)', opacity: 0.25, offset: 0.45 }, { transform: 'scale(1)', opacity: 0.55 }], { duration: ms });
          await animate(hop, [{ transform: 'translateY(0) scale(1, 1)' }, { transform: 'translateY(-40px) scale(0.96, 1.05)', offset: 0.45 }, { transform: 'translateY(0) scale(1.07, 0.92)', offset: 0.9 }, { transform: 'translateY(0) scale(1, 1)' }], { duration: ms, easing: 'ease-out' });
        }
        press(id); ring(xy(id).x, xy(id).y, p.color, xy(id).r * 0.8);
      }
      moving = -1; place();
      await wait(quick ? 0 : 220);
    },
    /** Agujero de gusano: el remolino se traga la ficha i, que sale disparada por su pareja. */
    async warp(i) {
      const p = players[i], c = L.cells[p.cell], m = L.cells[c.mate], [col] = WORM_COLORS[c.pair], { body } = parts(i);
      const arc = P(tunnelD(L, c, m), null, stroke(col, 30, { opacity: 0.2 })), dots = P(tunnelD(L, c, m), null, stroke('#FFFFFF', 9, { 'stroke-dasharray': '0.1 20', class: 'tb-march' })), tun = g({ class: 'tb-tunnel' }, [arc, P(tunnelD(L, c, m), null, stroke(col, 14, { 'stroke-dasharray': '0.1 20' })), dots]);
      layers.hints.appendChild(tun);
      tags[i].node.classList.add('is-away');
      ring(c.x, c.y, col, c.r); burst(c.x, c.y, [col, '#FFFFFF'], 8, 80);
      await animate(body, [{ transform: 'scale(1) rotate(0deg)', opacity: 1 }, { transform: 'scale(0.04) rotate(620deg)', opacity: 0.2 }], { duration: 700, easing: 'ease-in', fill: 'forwards' });
      // una chispa recorre el túnel
      const len = dots.getTotalLength?.() ?? 0;
      if (len && !calm() && !dead) {
        const sp = g(null, [C(0, 0, 26, top.K.glow(col, 0.9)), spark(0, 0, 20, '#FFFFFF')]); layers.fx.appendChild(sp);
        const t0 = performance.now(), dur = 620;
        await new Promise((res) => { const step = (t) => { const u = Math.min(1, (t - t0) / dur), e = u * u * (3 - 2 * u), pt = dots.getPointAtLength(len * e); sp.setAttribute('transform', tr(pt.x, pt.y)); if (u < 1 && !dead) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
        sp.remove();
      }
      p.cell = c.mate; place({ instant: true });
      tags[i].node.classList.remove('is-away');
      ring(m.x, m.y, col, m.r); burst(m.x, m.y, [col, '#FFFFFF', '#FFE066'], 14, 130); press(m.id);
      await animate(body, [{ transform: 'scale(0.04) rotate(-620deg)', opacity: 0.2 }, { transform: 'scale(1.18) rotate(0deg)', opacity: 1, offset: 0.8 }, { transform: 'scale(1) rotate(0deg)', opacity: 1 }], { duration: 640, easing: 'ease-out', fill: 'forwards' });
      body.getAnimations().forEach((a) => a.cancel());
      tun.remove();
    },
    /** Cometa: cruza el cielo por encima de la ficha i y le deja una estela de chispas (tira otra vez). */
    async comet(i) {
      const c = L.cells[players[i].cell];
      ring(c.x, c.y, '#7BE7F7', c.r); burst(c.x, c.y - 60, ['#7BE7F7', '#FFFFFF', '#FFF3B0'], 16, 150);
      if (calm() || dead) return;
      const grad = top.K.memo('cometfx', () => top.K.d.lin([[0, '#FFFFFF', 1], [0.3, '#7BE7F7', 0.8], [1, '#7BE7F7', 0]], 1, 0, 0, 0));
      const cm = g(null, [P('M0 -14L-330 -3L-330 3L0 14Z', grad), C(0, 0, 44, top.K.glow('#BDF0FF', 0.9)), C(0, 0, 19, '#FFFFFF'), C(0, 0, 19, null, stroke('#7BE7F7', 4))]), w = g({ transform: `translate(${f(c.x)} ${f(c.y - 70)}) rotate(-24)` }, [cm]);
      layers.fx.appendChild(w);
      await cm.animate([{ transform: 'translateX(-760px)', opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { transform: 'translateX(760px)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.4,0,.6,1)' }).finished.catch(() => {});
      w.remove();
    },
    /** Deja el dado en la bandeja con un valor (y su medalla) o, con null, listo para tirar (la bandeja se vuelve botón). */
    setDice(n) {
      const ready = n == null;
      trayBtn.classList.toggle('is-ready', ready); trayBtn.setAttribute('aria-disabled', String(!ready)); trayBtn.setAttribute('tabindex', ready ? 0 : -1);
      dieWrap.classList.toggle('is-ready', ready);
      if (ready) die.node.classList.remove('has-medal'); else die.set(n);
      return el0;
    },
    /**
     * Tirada: el dado salta de la bandeja, rueda por encima del mapa y cae con un aplastón; entonces el número sale
     * GIGANTE un instante (se lee desde el fondo del aula) y se recoge en su medalla.
     */
    async roll(n) {
      trayBtn.classList.remove('is-ready'); trayBtn.setAttribute('aria-disabled', 'true'); trayBtn.setAttribute('tabindex', -1); dieWrap.classList.remove('is-ready');
      die.node.classList.remove('has-medal');
      const fly = dieWrap.firstChild, quick = calm();
      if (!quick) {
        spinTimer = setInterval(() => die.set(1 + Math.floor(Math.random() * 6), { medal: false }), 130);
        const dx = (L.cx - tray.x) * 0.36 / k, dy = (L.cy - tray.y) * 0.36 / k;
        animate(die.shadow, [{ transform: 'scale(1)', opacity: 0.45 }, { transform: 'scale(0.55)', opacity: 0.2, offset: 0.3 }, { transform: 'scale(1)', opacity: 0.45, offset: 0.62 }, { transform: 'scale(0.8)', opacity: 0.3, offset: 0.78 }, { transform: 'scale(1)', opacity: 0.45 }], { duration: 1050 });
        await animate(fly, [
          { transform: 'translate(0, 0) rotate(0deg) scale(1)', easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: `translate(${f(dx * 0.6)}px, ${f(dy * 0.6 - 170)}px) rotate(200deg) scale(1.34)`, offset: 0.3, easing: 'cubic-bezier(.6,0,.9,.5)' },
          { transform: `translate(${f(dx)}px, ${f(dy)}px) rotate(380deg) scale(1.1, 0.86)`, offset: 0.56, easing: 'cubic-bezier(.2,.7,.4,1)' },
          { transform: `translate(${f(dx * 0.5)}px, ${f(dy * 0.5 - 76)}px) rotate(560deg) scale(1.16)`, offset: 0.76, easing: 'cubic-bezier(.6,0,.9,.5)' },
          { transform: 'translate(0, 0) rotate(720deg) scale(1.14, 0.82)', offset: 0.93 },
          { transform: 'translate(0, 0) rotate(720deg) scale(1)' },
        ], { duration: 1050 });
        clearInterval(spinTimer); spinTimer = 0;
      }
      if (dead) return;
      die.set(n);
      ring(tray.x, tray.y, '#FFE066', tray.r * 0.8); burst(tray.x, tray.y - 30 * k, ['#FFE066', '#FFFFFF', '#FFD23F'], 10, 150);
      await animate(die.medal.firstChild, [
        { transform: 'translate(-46px, 54px) scale(0) rotate(-40deg)', easing: 'cubic-bezier(.2,.9,.3,1.2)' },
        { transform: 'translate(-46px, 44px) scale(3.1) rotate(4deg)', offset: 0.26 },
        { transform: 'translate(-46px, 44px) scale(2.9) rotate(0deg)', offset: 0.72, easing: 'cubic-bezier(.5,0,.3,1)' },
        { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      ], { duration: 980 });
    },
    /** Abre o cierra las puertas doradas de las pasarelas (abiertas para quien tiene todos los emblemas). */
    setGates(open) { live.s.classList.toggle('is-gates-open', !!open); return el0; },
    /** Solo se anima el planeta de la estación en juego (los demás esperan quietos). */
    setLiveStation(packId) {
      live.s.querySelectorAll('.tb-station').forEach((s) => {
        const on = s.dataset.pack === packId && !calm(), slot = s.querySelector('.tb-station__planet');
        if (on === s.classList.contains('is-live')) return;
        s.classList.toggle('is-live', on);
        if (on) { const st = L.stations.find((x) => x.pack.id === packId), size = st.planet.size; slot.replaceChildren(nest(planetEl(st.pack, { size: null, face: true, animated: true }), -size / 2, -size / 2, size)); } else slot.replaceChildren();
      });
      return el0;
    },
    /** Llegada a la Gran Estrella: destellos y un estallido dorado alrededor del sol. */
    async starArrive(i) {
      ring(L.cx, L.cy, '#FFE066', 120); burst(L.cx, L.cy, ['#FFE066', '#FFFFFF', '#FFB020', players[i]?.color ?? '#FF7AD9'], 26, 300);
      await animate(live.s.querySelector('.tb-sun'), [{ transform: `translate(${f(L.cx)}px, ${f(L.cy)}px) scale(1)` }, { transform: `translate(${f(L.cx)}px, ${f(L.cy)}px) scale(1.22)`, offset: 0.4 }, { transform: `translate(${f(L.cx)}px, ${f(L.cy)}px) scale(1)` }], { duration: 900, easing: 'ease-in-out' });
    },
    /** Estallido de chispas sobre una casilla (acierto, emblema…). */
    burst(id, colors) { const c = L.cells[id]; ring(c.x, c.y, colors?.[0], c.r); burst(c.x, c.y - 40, colors); return el0; },
    /** Centro de una casilla en píxeles de la ventana (para que las capas HTML nazcan de ella). */
    pointOf(id) { const c = L.cells[id], b = top.s.getBoundingClientRect(); return { x: b.left + c.x / L.W * b.width, y: b.top + c.y / L.H * b.height, scale: b.width / L.W }; },
    /** Pausa todo lo que se mueve (el tablero se queda montado debajo de la pregunta). */
    pause(on) { el0.classList.toggle('is-paused', !!on); return el0; },
    /** Al salir de la pantalla: corta animaciones, temporizadores y oyentes, y quita el tablero del documento. */
    destroy() {
      if (dead) return;
      dead = true; onPick = null; el0.onRoll = null;
      clearInterval(spinTimer); ac.abort();
      el0.getAnimations?.({ subtree: true }).forEach((a) => a.cancel());
      el0.replaceChildren(); el0.remove();
      players = []; tokens = []; tags = [];
    },
  });
  const pick = (ev) => { const t = ev.target.closest?.('[data-target]'); if (t && onPick) { onPick(+t.dataset.target); return true; } return false; };
  const rollNow = (ev) => { if (ev.target.closest?.('.tb-tray.is-ready')) { el0.onRoll?.(); return true; } return false; };
  top.s.addEventListener('click', (ev) => { pick(ev) || rollNow(ev); }, { signal: ac.signal });
  top.s.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && (pick(ev) || rollNow(ev))) ev.preventDefault(); }, { signal: ac.signal });
  return el0;
}
/** Quita del documento la hoja de símbolos compartida (planetas, Lumi y emblemas). Llámalo al salir del modo. */
export function releaseSheet() { sheet?.svg.remove(); sheet = null; }

/** Icono de casilla para leyendas y botones. kind: 'planet' | 'station' | 'worm' | 'comet' | 'lumi' | 'star' | 'gate'. */
export function cellIconEl(kind, { pack, pair = 'a', size = 40, title } = {}) {
  const d = defs(), K = kit(d), s = root('-56 -58 112 116', { size, title, cls: 'tb-cellicon' });
  s.appendChild(d.el);
  if (kind === 'planet' || kind === 'station') pack = tripPacks([pack ?? {}])[0];
  let nodes;
  if (kind === 'station') nodes = padCell(K, pack, 46);
  else if (kind === 'worm') { const w = wormCell(K, pair, 40); nodes = [w.base, w.live, w.badge]; }
  else if (kind === 'comet') nodes = cometCell(K, 42);
  else if (kind === 'lumi') nodes = g({ transform: 'translate(0 8)' }, lumiCell(K, 40));
  else if (kind === 'star') { const st = greatStar(K, { name: false }); nodes = g({ transform: 'scale(0.37)' }, [st.halo, st.rays, st.body]); }
  else if (kind === 'gate') nodes = [g({ transform: 'rotate(90) scale(1.25)' }, gateNodes(K, 34, 90)), g({ transform: 'scale(1.1)' }, gateSign(K, pack?.n ?? 6))];
  else nodes = planetCell(K, pack, 42);
  s.appendChild(g(null, nodes));
  return s;
}

// ═════════════════════════ Pasaporte ═════════════════════════
const btn = (label, onclick, cls = 'btn--primary') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, [h('span', { class: 'btn__face' }, [h('span', { class: 'btn__label', text: label })])]);
/**
 * Pasaporte de un jugador: una libreta con su lomo de color, su foto (el avatar, con la chapa de su forma), curso y puntos,
 * el marcador grande «2/6» y la página de sellos, con un hueco por planeta de la partida.
 * @param {{name:string, avatar:string|object, color:string, shape:string, emblems:string[], grade?:string, points?:number}} player
 * @param {Array} packs  los planetas de la partida
 * @param {{compact?:boolean}} o  compact: una sola fila (para 5 y 6 jugadores o pantallas pequeñas)
 * @returns {HTMLElement & { refresh(), setTurn(on), slotOf(packId), stamp(packId) }}
 * En pantallas pequeñas el CSS lo encoge solo: libreta mini, ficha de dos líneas (5 y 6 jugadores) o chapa de avatar y cuenta.
 */
export function passportEl(player, packs, { compact = false } = {}) {
  packs = tripPacks(packs);
  const name = String(player.name ?? '').trim() || '?';
  const meta = h('span', { class: 'tb-pass__meta' }), count = h('b', { class: 'tb-pass__num' });
  const slots = packs.map((pk) => h('span', { class: 'tb-slot', 'data-pack': pk.id }));
  const card = h('article', { class: `tb-pass${compact ? ' tb-pass--compact' : ''}`, 'aria-label': `Pasaporte de ${name}` }, [
    h('span', { class: 'tb-pass__av' }, [avatarEl(player.avatar, { size: null, title: name }), shapeEl(player, { size: null })]),
    h('div', { class: 'tb-pass__id' }, [h('b', { class: 'tb-pass__name', text: name }), meta, h('span', { class: 'tb-pass__flag', text: 'Le toca' })]),
    h('span', { class: 'tb-pass__count' }, [count, h('span', { text: `/${packs.length}` })]),
    h('div', { class: 'tb-pass__page' }, slots),
  ]);
  card.style.setProperty('--pc', player.color);
  const paint = (slot, pk) => { const has = player.emblems.includes(pk.id); if (slot.dataset.has !== String(has)) { slot.dataset.has = has; slot.replaceChildren(emblemEl(pk, { size: null, earned: has })); } };
  card.refresh = () => {
    slots.forEach((s, i) => paint(s, packs[i]));
    count.textContent = player.emblems.length;
    meta.textContent = [compact && player.points != null ? null : player.grade, player.points != null ? `${player.points} puntos` : null].filter(Boolean).join(' · ');
    card.querySelector('.tb-pass__count').setAttribute('aria-label', `${player.emblems.length} de ${packs.length} emblemas`);
    card.classList.toggle('is-full', player.emblems.length >= packs.length);
    return card;
  };
  card.setTurn = (on) => { card.classList.toggle('is-turn', !!on); return card; };
  card.slotOf = (packId) => slots[packs.findIndex((p) => p.id === packId)] ?? null;
  /** Estampa el sello recién ganado (el jugador ya debe tenerlo en `emblems`): en el mismo instante cambia el hueco y salta el contador. */
  card.stamp = (packId) => {
    const s = card.slotOf(packId), cnt = card.querySelector('.tb-pass__count');
    card.refresh();
    for (const e of [s, cnt]) if (e) { e.classList.remove('is-stamped'); void e.offsetWidth; e.classList.add('is-stamped'); }
    return card;
  };
  return card.refresh();
}

// ═════════════════════════ Ceremonias y momentos (capas HTML sobre la pantalla) ═════════════════════════
/**
 * Convierte `over` (ya montada dentro de `host`) en una capa modal de verdad: aria-modal, el resto de `host` queda inerte
 * (ni el ratón ni el tabulador ni el lector de pantalla llegan al mapa de debajo) y el foco entra en la capa.
 * Devuelve la función que lo deshace y devuelve el foco a donde estaba. Las ceremonias de este módulo ya la usan.
 * @param {HTMLElement} host   @param {HTMLElement} over   @param {{focus?:Element|null}} o  focus: a dónde va el foco
 */
export function modalLayer(host, over, { focus = null } = {}) {
  const back = document.activeElement, held = [...host.children].filter((c) => c !== over && !c.inert);
  over.setAttribute('aria-modal', 'true');
  for (const c of held) c.inert = true;
  const to = focus ?? over.querySelector('button:not([disabled]), [tabindex="-1"], [tabindex="0"]');
  if (to) { if (!to.matches('button, a, input, [tabindex]')) to.setAttribute('tabindex', '-1'); to.focus({ preventScroll: true }); }
  let done = false;
  return () => { if (done) return; done = true; for (const c of held) c.inert = false; if (back?.isConnected && back !== document.body) back.focus?.({ preventScroll: true }); };
}
function raysEl(color, cls = '') {
  const s = root('-100 -100 200 200', { cls: `tb-rays ${cls}`.trim() }), d = defs();
  let dd = '';
  for (let i = 0; i < 14; i++) { const a = i * 360 / 14, w = 6.4; dd += `M0 0L${f(Math.cos((a - w) * RAD) * 100)} ${f(Math.sin((a - w) * RAD) * 100)}L${f(Math.cos((a + w) * RAD) * 100)} ${f(Math.sin((a + w) * RAD) * 100)}Z`; }
  s.appendChild(d.el);
  s.appendChild(g({ class: 'tb-spin tb-spin--mid' }, [P(dd, d.rad([[0, tint(color, 0.55), 0.85], [0.5, color, 0.42], [1, color, 0]], 0, 0, 100, true))]));
  return s;
}
function confetti(n, colors, cls = 'tb-conf') {
  const out = [];
  for (let i = 0; i < n; i++) {
    const e = h('i', { class: `${cls} ${cls}--${i % 3}` }), a = i / n * TAU + Math.random() * 0.3, dist = 26 + Math.random() * 30;
    e.style.setProperty('--dx', `${f(Math.cos(a) * dist)}vmin`); e.style.setProperty('--dy', `${f(Math.sin(a) * dist * 0.8 - 6)}vmin`);
    e.style.setProperty('--x', `${f(Math.random() * 100)}%`); e.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
    e.style.setProperty('--col', colors[i % colors.length]); e.style.setProperty('--del', `${(i % 9) * 0.07 + Math.random() * 0.1}s`); e.style.setProperty('--dur', `${f(2.6 + Math.random() * 2.2)}s`);
    out.push(e);
  }
  return out;
}
/**
 * Ganar un emblema: rayos del color del planeta, el sello dorado con el planeta y su cara, el nombre gigante y debajo la
 * tira «Pasaporte de …» con el hueco que se ilumina. Al pulsar «¡Genial!» el sello vuela hasta `target` (su hueco del
 * pasaporte de la pantalla) y la promesa se cumple: ahí el llamante lo estampa con passport.stamp().
 * @param {HTMLElement} host  dónde se monta la capa (ocupa todo su hueco)
 * @param {{pack, player, packs, target?:Element|null, auto?:number, hold?:boolean}} o
 *   player.emblems todavía SIN el nuevo · auto: ms para cerrarse sola (0 = espera al botón) · hold: no se cierra (capturas)
 */
export async function emblemCeremony(host, { pack, player, packs, target = null, auto = 0, hold = false }) {
  packs = tripPacks(packs); pack = packs.find((x) => x.id === pack.id) ?? tripPacks([pack])[0];
  const [c0] = pack.colors, n = new Set([...player.emblems, pack.id]).size, pname = String(player.name ?? '').trim() || '?';
  const big = emblemEl(pack, { size: null, ribbons: true });
  const strip = h('div', { class: 'tb-cer__strip' }, [
    h('span', { class: 'tb-cer__av' }, [avatarEl(player.avatar, { size: null })]),
    h('div', { class: 'tb-cer__who' }, [h('b', { text: `Pasaporte de ${pname}` }), h('span', { text: `${n} de ${packs.length} emblemas` })]),
    h('div', { class: 'tb-cer__slots' }, packs.map((pk) => h('span', { class: `tb-slot${pk.id === pack.id ? ' is-new' : ''}` }, [emblemEl(pk, { size: null, earned: pk.id === pack.id || player.emblems.includes(pk.id) })]))),
  ]);
  let done; const closed = new Promise((res) => { done = res; });
  const ok = btn('¡Genial!', () => done());
  ok.classList.add('tb-cer__ok', 'btn--lg');
  const lumi = lumiEl({ size: null, mood: 'cheer', animated: true });
  const over = h('div', { class: 'tb-cer', role: 'dialog', 'aria-label': `Emblema de ${shortName(pack)} conseguido` }, [
    h('div', { class: 'tb-cer__veil' }),
    h('div', { class: 'tb-cer__box' }, [
      h('p', { class: 'tb-cer__kick', text: '¡Emblema conseguido!' }),
      h('div', { class: 'tb-cer__medal' }, [raysEl(c0), h('div', { class: 'tb-cer__emblem' }, [big]), ...confetti(26, ['#FFE066', '#FFFFFF', c0, tint(c0, 0.5), '#FF7AD9', '#35E6D2'])]),
      h('h2', { class: 'tb-cer__name', text: shortName(pack) }),
      strip, ok,
    ]),
    h('div', { class: 'tb-cer__lumi' }, [h('p', { class: 'tb-cer__say', text: '¡Bravo! ¡Uno más para tu pasaporte!' }), lumi]),
  ]);
  over.style.setProperty('--pc', player.color); over.style.setProperty('--c0', c0); over.style.setProperty('--c0-hi', tint(c0, 0.55));
  host.appendChild(over);
  if (hold) return new Promise(() => {});
  const release = modalLayer(host, over, { focus: ok });
  if (auto) setTimeout(done, auto);
  await closed;
  // el sello vuela hasta su hueco del pasaporte
  if (target?.isConnected && !calm()) {
    const a = big.getBoundingClientRect(), b = target.getBoundingClientRect(), sz = a.width * 0.9;
    const fly = h('div', { class: 'tb-fly-emblem' }, [emblemEl(pack, { size: null })]);
    Object.assign(fly.style, { width: `${sz}px`, height: `${sz}px`, left: `${a.left + a.width / 2 - sz / 2}px`, top: `${a.top + a.height * 0.42 - sz / 2}px` });
    document.body.appendChild(fly);
    over.classList.add('is-out');
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height * 0.42), sc = b.width / sz;
    await fly.animate([{ transform: 'translate(0, 0) scale(1) rotate(0deg)' }, { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 70}px) scale(${(1 + sc) / 2 + 0.1}) rotate(-14deg)`, offset: 0.5 }, { transform: `translate(${dx}px, ${dy}px) scale(${sc}) rotate(0deg)` }], { duration: 820, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }).finished.catch(() => {});
    fly.remove();
  } else { over.classList.add('is-out'); await wait(calm() ? 0 : 300); }
  over.remove(); release();
}

/**
 * Ganar la partida: la Gran Estrella a lo grande, el ganador delante con su corona, todos sus emblemas en fila y la
 * clasificación de los demás. Devuelve la capa (con .close()).
 * @param {HTMLElement} host
 * @param {{winner, players:Array, packs:Array, onAgain?:Function, onExit?:Function}} o
 */
export function victoryCeremony(host, { winner, players, packs, onAgain, onExit }) {
  packs = tripPacks(packs);
  const rest = players.filter((p) => p !== winner).sort((a, b) => b.emblems.length - a.emblems.length || (b.points ?? 0) - (a.points ?? 0));
  const crown = root('-40 -30 80 52', { cls: 'tb-vic__crown' }), cd = defs();
  crown.appendChild(cd.el);
  crown.appendChild(g(null, [P('M-34 18L-38 -18L-17 -2L0 -26L17 -2L38 -18L34 18Z', cd.lin([[0, GOLD[0]], [0.5, GOLD[1]], [1, GOLD[2]]]), stroke(GOLD_INK, 3.4)), P('M-30 10H30', null, stroke('#FFFBE0', 3, { opacity: 0.8 })), C(0, 4, 4.6, '#FF5B8A', stroke(GOLD_INK, 1.6)), C(-18, 6, 3.4, '#35C8F5', stroke(GOLD_INK, 1.4)), C(18, 6, 3.4, '#3DDC84', stroke(GOLD_INK, 1.4)), C(0, -26, 4, '#FFFBE0', stroke(GOLD_INK, 1.6)), C(-38, -18, 3.4, '#FFFBE0', stroke(GOLD_INK, 1.4)), C(38, -18, 3.4, '#FFFBE0', stroke(GOLD_INK, 1.4))]));
  const over = h('div', { class: 'tb-vic', role: 'dialog', 'aria-label': `${winner.name} ha ganado El Gran Viaje` }, [
    h('div', { class: 'tb-vic__veil' }),
    h('div', { class: 'tb-vic__sky' }, confetti(46, ['#FFE066', '#FFFFFF', '#FF7AD9', '#35E6D2', '#B58CFF', winner.color], 'tb-rain')),
    h('div', { class: 'tb-vic__box' }, [
      h('p', { class: 'tb-vic__kick', text: '¡Fin del Gran Viaje!' }),
      h('div', { class: 'tb-vic__hero' }, [
        raysEl('#FFD23F', 'tb-vic__rays'),
        h('div', { class: 'tb-vic__star' }, [greatStarEl({ size: null, animated: true })]),
        h('div', { class: 'tb-vic__winner' }, [crown, h('span', { class: 'tb-vic__av' }, [avatarEl(winner.avatar, { size: null, animated: true, title: winner.name }), shapeEl(winner, { size: null })])]),
      ]),
      h('h2', { class: 'tb-vic__title' }, ['¡', h('b', { text: winner.name }), ' ha conquistado la Gran Estrella!']),
      h('div', { class: 'tb-vic__emblems', 'aria-label': `Sus ${packs.length} emblemas` }, packs.map((pk, i) => { const e = h('span', { class: 'tb-vic__emblem' }, [emblemEl(pk, { size: null, ribbons: true })]); e.style.setProperty('--i', i); return e; })),
      rest.length ? h('ol', { class: 'tb-vic__rest', 'aria-label': 'Los demás viajeros' }, rest.map((p, i) => {
        const li = h('li', { class: 'tb-vic__row' }, [h('span', { class: 'tb-vic__pos', text: `${i + 2}.º` }), h('span', { class: 'tb-vic__rav' }, [avatarEl(p.avatar, { size: null })]), h('b', { text: p.name }), h('span', { class: 'tb-vic__n', text: `${p.emblems.length}/${packs.length}` })]);
        li.style.setProperty('--pc', p.color);
        return li;
      })) : null,
      h('div', { class: 'tb-vic__btns' }, [onAgain ? btn('Jugar otra vez', () => onAgain(), 'btn--primary btn--lg') : null, onExit ? btn('Salir', () => onExit(), 'btn--secondary btn--lg') : null]),
    ]),
  ]);
  over.style.setProperty('--pc', winner.color);
  host.appendChild(over);
  const release = modalLayer(host, over, { focus: over.querySelector('.btn') ?? over.querySelector('.tb-vic__title') });
  over.close = () => { over.remove(); release(); };
  return over;
}

/**
 * Paso a la pregunta: el planeta de la casilla crece desde su sitio en el mapa hasta el centro, con un rótulo, y se
 * recoge. Se cumple cuando toca enseñar la pregunta (el tablero se queda montado y en pausa debajo).
 * @param {HTMLElement} host
 * @param {{pack, from?:{x:number,y:number}, kick?:string, title?:string, sub?:string, ms?:number}} o   from: board.pointOf(casilla)
 */
export async function questionIntro(host, { pack, from = null, kick = 'Casilla de planeta', title, sub = '', ms = 1500 }) {
  if (calm()) return;
  pack = tripPacks([pack])[0];
  const hr = host.getBoundingClientRect();
  const over = h('div', { class: 'tb-ask', role: 'status' }, [
    h('div', { class: 'tb-ask__veil' }),
    h('div', { class: 'tb-ask__box' }, [
      h('div', { class: 'tb-ask__planet' }, [raysEl(pack.colors[0], 'tb-ask__rays'), planetEl(pack, { size: null, face: true, animated: true })]),
      h('p', { class: 'tb-ask__kick', text: kick }),
      h('h2', { class: 'tb-ask__title' }, title ? [title] : ['Pregunta de ', h('b', { text: shortName(pack) })]),
      sub ? h('p', { class: 'tb-ask__sub', text: sub }) : null,
    ]),
  ]);
  over.style.setProperty('--c0', pack.colors[0]); over.style.setProperty('--c0-hi', tint(pack.colors[0], 0.55));
  over.style.setProperty('--ox', `${f((from?.x ?? hr.left + hr.width / 2) - hr.left - hr.width / 2)}px`); over.style.setProperty('--oy', `${f((from?.y ?? hr.top + hr.height / 2) - hr.top - hr.height * 0.4)}px`);
  host.appendChild(over);
  await wait(ms);
  over.classList.add('is-out');
  await wait(260);
  over.remove();
}

/**
 * Casilla de Lumi: la mascota pregunta de qué planeta quieres la pregunta. Se cumple con el planeta elegido.
 * @param {HTMLElement} host
 * @param {{packs:Array, player?:object}} o
 */
export function planetChooser(host, { packs, player = null }) {
  packs = tripPacks(packs);
  return new Promise((res) => {
    let release = () => {};
    const lumi = lumiEl({ size: null, mood: 'point', animated: true });
    const over = h('div', { class: 'tb-pick', role: 'dialog', 'aria-label': 'Casilla de Lumi: elige planeta' }, [
      h('div', { class: 'tb-pick__veil' }),
      h('div', { class: 'tb-pick__box' }, [
        h('div', { class: 'tb-pick__head' }, [h('div', { class: 'tb-pick__lumi' }, [lumi]), h('div', null, [h('p', { class: 'tb-pick__kick', text: '¡Casilla de Lumi!' }), h('h2', { class: 'tb-pick__title', text: player?.name ? `${player.name}, ¿de qué planeta quieres la pregunta?` : '¿De qué planeta quieres la pregunta?' })])]),
        h('div', { class: `tb-pick__grid tb-pick__grid--${packs.length}` }, packs.map((pk, i) => {
          const b = h('button', { type: 'button', class: 'tb-pick__opt', onclick: () => { over.remove(); release(); res(pk); } }, [h('span', { class: 'tb-pick__planet' }, [planetEl(pk, { size: null, face: true, animated: false })]), h('b', { text: shortName(pk) }), h('span', { text: pk.subject ?? '' })]);
          b.style.setProperty('--c0', pk.colors[0]); b.style.setProperty('--c1', pk.colors[1]); b.style.setProperty('--i', i);
          return b;
        })),
      ]),
    ]);
    host.appendChild(over);
    release = modalLayer(host, over);
  });
}

/** Cartel breve sobre el tablero («¡Tiras otra vez!», «¡Atajo!»…). Se quita solo. top: arriba, para no tapar el centro del mapa. */
export async function boardBanner(host, { text: str, icon = null, color = '#FFD166', ms = 1300, top = false }) {
  const b = h('div', { class: `tb-banner${top ? ' tb-banner--top' : ''}`, role: 'status' }, [icon ? h('span', { class: 'tb-banner__ico' }, [icon]) : null, h('b', { text: str })]);
  b.style.setProperty('--c0', color);
  host.appendChild(b);
  await wait(calm() ? ms * 0.7 : ms);
  b.classList.add('is-out');
  await wait(calm() ? 0 : 220);
  b.remove();
}

/**
 * Cámara para pantallas pequeñas: acerca el mapa, sigue a la ficha, encuadra varios destinos a la vez y se deja arrastrar
 * con un dedo y acercar o alejar con dos. `stage` recorta y `board` se mueve dentro.
 * El zum no es fijo: se calcula para que una casilla mida al menos `minCell` píxeles en cualquier móvil.
 * @param {{zoom?:number, minCell?:number, onChange?:(on:boolean)=>void, onMove?:()=>void}} o
 *   zoom: zum mínimo al acercar · onChange: al acercar o alejar · onMove: cada vez que cambia el encuadre
 * @returns {{ on:boolean, set(on), toggle(), follow(cellId), fit(cellIds), sees(cellId), where(cellId), refresh(), destroy() }}
 */
export function boardCamera(stage, board, { zoom = 1.6, minCell = 46, onChange = null, onMove = null } = {}) {
  const L = board.spec, cam = { on: false, x: 0.5, y: 0.5, z: zoom }, ac = new AbortController(), o = { signal: ac.signal };
  const size = () => ({ sw: stage.clientWidth, sh: stage.clientHeight, bw: board.offsetWidth, bh: board.offsetHeight });
  /** Zum de trabajo: el que deja la casilla en `minCell` píxeles (nunca menos que `zoom`). */
  const base = () => { const { bw } = size(); return Math.max(zoom, minCell / Math.max(1, 2 * L.r.cell * bw / L.W)); };
  const apply = (instant = false) => {
    const { sw, sh, bw, bh } = size();
    board.classList.toggle('is-instant', instant);
    if (!cam.on) { board.style.transform = ''; onMove?.(); return; }
    const w = bw * cam.z, hh = bh * cam.z, ox = (sw - bw) / 2, oy = (sh - bh) / 2;
    const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));       // si el mapa es menor que el visor, se centra
    const tx = clamp(sw / 2 - cam.x * w, sw - w, 0) - ox, ty = clamp(sh / 2 - cam.y * hh, sh - hh, 0) - oy;
    board.style.transform = `translate(${f(tx)}px, ${f(ty)}px) scale(${f(cam.z * 1000) / 1000})`;
    cam.tx = tx + ox; cam.ty = ty + oy;
    onMove?.();
  };
  cam.set = (on) => { cam.on = !!on; cam.z = base(); stage.classList.toggle('is-zoom', cam.on); apply(); onChange?.(cam.on); return cam; };
  cam.toggle = () => cam.set(!cam.on);
  /** Centra la ficha de una casilla, al zum de trabajo. */
  cam.follow = (cellId) => { const c = L.cells[cellId]; cam.z = base(); cam.x = c.x / L.W; cam.y = (c.y - 30) / L.H; apply(); return cam; };
  /** Encuadra a la vez todas esas casillas (la ficha y sus destinos): centra su caja y aleja lo justo para que quepan. */
  cam.fit = (ids, { pad = 72 } = {}) => {
    const cs = ids.map((id) => L.cells[id]).filter(Boolean); if (!cs.length) return cam;
    const { sw, sh, bw } = size(), u = bw / L.W, m = pad * L.k;
    const x0 = Math.min(...cs.map((c) => c.x - c.r)) - m, x1 = Math.max(...cs.map((c) => c.x + c.r)) + m, y0 = Math.min(...cs.map((c) => c.y - c.r)) - m * 1.5, y1 = Math.max(...cs.map((c) => c.y + c.r)) + m;
    cam.z = Math.max(1, base() * 0.66, Math.min(base(), sw / ((x1 - x0) * u), sh / ((y1 - y0) * u)));      // aleja lo justo, pero nunca tanto que los destinos no se puedan tocar
    cam.x = (x0 + x1) / 2 / L.W; cam.y = (y0 + y1) / 2 / L.H; apply();
    return cam;
  };
  /** Dónde cae una casilla en el visor, en píxeles de `stage`, y si se ve entera: { x, y, visible }. */
  cam.where = (cellId) => {
    const c = L.cells[cellId], { sw, sh, bw, bh } = size(), u = bw / L.W * (cam.on ? cam.z : 1), x = (cam.on ? cam.tx : (sw - bw) / 2) + c.x * u, y = (cam.on ? cam.ty : (sh - bh) / 2) + c.y * u, m = c.r * u * 0.7;
    return { x, y, visible: !cam.on || (x > m && x < sw - m && y > m && y < sh - m) };
  };
  /** ¿Se ve ahora mismo esa casilla en el visor? (para ofrecer un botón «Mi ficha» o una flecha en el borde cuando no) */
  cam.sees = (cellId) => cam.where(cellId).visible;
  cam.refresh = () => { if (cam.on) cam.z = base(); apply(true); };
  const pts = new Map(); let drag = null, pinch = null;
  const span = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  stage.addEventListener('pointerdown', (ev) => {
    if (!cam.on) return;
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pts.size === 2) { pinch = { d: span(), z: cam.z }; drag = null; return; }
    if (!ev.target.closest?.('[data-target], .tb-tray.is-ready, button')) drag = { x: ev.clientX, y: ev.clientY, cx: cam.x, cy: cam.y, moved: false };
  }, o);
  stage.addEventListener('pointermove', (ev) => {
    if (!pts.has(ev.pointerId)) return;
    pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && pts.size === 2) { cam.z = Math.min(base() * 1.6, Math.max(1, pinch.z * span() / Math.max(1, pinch.d))); apply(true); return; }
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    cam.x = Math.min(1, Math.max(0, drag.cx - dx / (board.offsetWidth * cam.z))); cam.y = Math.min(1, Math.max(0, drag.cy - dy / (board.offsetHeight * cam.z)));
    apply(true);
  }, o);
  const end = (ev) => { pts.delete(ev.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) drag = null; board.classList.remove('is-instant'); };
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(type, end, o);
  /** Suelta los oyentes y deja el mapa sin acercar (llámalo antes de reconstruir el tablero o al salir). */
  cam.destroy = () => { ac.abort(); pts.clear(); cam.on = false; stage.classList.remove('is-zoom'); board.style.transform = ''; };
  return cam;
}
