// TriviGalaxia · «El Gran Viaje» · EL TABLERO, común a todos los mapas.
// boardEl() monta los tres lienzos, le pide al MAPA que pinte su fondo, su camino y sus casillas (paint()) y pone encima
// todo lo que no cambia de un mapa a otro: las pistas de destino con letras, el dado, las fichas y sus etiquetas, los
// efectos y los movimientos. Del mapa solo lee su `spec` (docs/TABLERO-MAPAS.md, «Interfaz de un mapa»).
import { el, g, P, C, R as box, f, stroke, root, defs, uid, spark, starD } from '../core.js';
import { planetEl } from '../planets.js';
import { TAU, RAD, NIGHT, tr, nest, text, smooth, circleD, wait, calm, h, kit } from './base.js';
import { WORM_COLORS, tripPacks, cellName, twinHints, boxAt, boxHit, circleHit, outside, bodyR, textW } from './reglas.js';
import { diceNodes, tokenNodes, tagNodes } from './piezas.js';
import { mapOf } from './mapas/index.js';

// ═════════════════════════ El tablero ═════════════════════════
const LETTERS = 'ABCDEF', FLAG = '¡Emblema!';
const ringHit = (x, y, r, ox, oy, or) => Math.max(0, r + or - Math.hypot(x - ox, y - oy));
/**
 * Pistas de una tirada. options = reachable(), en el orden en que se ofrecen (la primera es la «A»). Devuelve { under, over }:
 *   under (va bajo las fichas): un velo que apaga el mapa menos los destinos, y la ruta dorada de puntos hasta cada uno
 *   over  (va sobre las fichas): en cada destino, halo dorado, aro blanco grueso y una chapa con su letra (A, B, C…)
 *         que lo señala desde el lado más despejado: nunca encima de la cinta de un planeta ni de la ficha que juega.
 *         Donde se juega un emblema (la opción lleva `emblem`), la chapa lleva además un cartel que lo dice: «★ ¡Emblema!».
 *         Si no cabe sin pisar otro destino u otro cartel, o sin salirse de lo que se ve, se queda en la estrella: «★»
 * @param {{K?:object, avoid?:Array<{x0,y0,x1,y1}>}} o  K: caja de pinturas del lienzo · avoid: cajas que las chapas no deben tapar
 *   flag: tamaño mínimo de la letra del cartel «¡Emblema!», en unidades del mapa · view: el trozo de mapa que se ve ({ x0, y0, x1, y1 }): el cartel no se sale de él
 */
export function hintNodes(spec, from, options, { K = null, avoid = [], flag: flagMin = 0, view = null } = {}) {
  const twins = twinHints(spec, from, options);      // dos destinos que se llaman igual no pueden sonar igual
  const under = [], over = [], k = spec.k, many = options.length > 1, cs = options.map((o) => spec.cells[o.id]);
  // el foco de cada destino: un agujero en el velo, sin pisar el del vecino
  const hole = cs.map((c) => c.r + (c.star ? 30 : 13) * k);
  cs.forEach((c, i) => cs.forEach((o, j) => { if (j <= i) return; const cut = (hole[i] + hole[j] - Math.hypot(c.x - o.x, c.y - o.y) + 3) / 2; if (cut > 0) { hole[i] -= cut; hole[j] -= cut; } }));
  const cr = spec.corner ?? 34;      // radio de las esquinas del mapa (el velo las respeta)
  let veil = `M${cr} 0H${f(spec.W - cr)}a${cr} ${cr} 0 0 1 ${cr} ${cr}V${f(spec.H - cr)}a${cr} ${cr} 0 0 1 -${cr} ${cr}H${cr}a${cr} ${cr} 0 0 1 -${cr} -${cr}V${cr}a${cr} ${cr} 0 0 1 ${cr} -${cr}Z`;
  cs.forEach((c, i) => { veil += circleD(c.x, c.y, hole[i]); });
  const mates = cs.filter((c) => c.kind === 'worm').map((c) => spec.cells[c.mate]).filter((m) => cs.every((c, i) => Math.hypot(c.x - m.x, c.y - m.y) > hole[i] + m.r + 12 * k));
  for (const m of mates) veil += circleD(m.x, m.y, m.r + 9 * k);
  under.push(P(veil, '#03041A', { 'fill-rule': 'evenodd', class: 'tb-veil' }));
  // los rastros no pisan el dibujo de ningún destino: con las paradas, el camino hacia uno puede atravesar otro
  const clip = uid(), trails = g({ 'clip-path': `url(#${clip})` });
  under.push(el('clipPath', { id: clip }, [P(`M0 0H${spec.W}V${spec.H}H0Z${cs.map((c, i) => circleD(c.x, c.y, hole[i] + 5 * k)).join('')}`, null, { 'clip-rule': 'evenodd' })]), trails);
  // si se para a mitad del camino hacia otro destino, su rastro ya está pintado
  const drawn = (o) => options.some((x) => x !== o && x.path.length > o.path.length && o.path.every((id, n) => x.path[n] === id));
  options.forEach((o, i) => {
    const pts = [from, ...o.path].map((id) => [spec.cells[id].x, spec.cells[id].y]), end = pts.at(-1), prev = pts.at(-2);
    // el rastro acaba en el aro del destino: no pisa su dibujo (ni la cara de la Gran Estrella)
    const len = Math.hypot(end[0] - prev[0], end[1] - prev[1]) || 1, t = Math.max(0.2, 1 - (hole[i] + 8 * k) / len);
    pts[pts.length - 1] = [prev[0] + (end[0] - prev[0]) * t, prev[1] + (end[1] - prev[1]) * t];
    const dd = smooth(pts);
    if (!drawn(o)) trails.append(P(dd, null, stroke('#FFE066', 26, { opacity: 0.2 })), P(dd, null, stroke('#4A2E00', 15, { 'stroke-dasharray': '0.1 22' })), P(dd, null, stroke('#FFE066', 10, { 'stroke-dasharray': '0.1 22', class: 'tb-march' })));
    const c = spec.cells[o.id];
    if (c.kind === 'worm') {   // el remolino enseña a dónde lleva
      const m = spec.cells[c.mate];
      under.push(P(tunnelOf(spec, c, m), null, stroke(WORM_COLORS[c.pair][0], 7, { 'stroke-dasharray': '0.1 17', opacity: 0.9, class: 'tb-march' })), C(m.x, m.y, m.r + 9 * k, null, stroke(WORM_COLORS[c.pair][0], 5, { 'stroke-dasharray': '7 9', class: 'tb-blink' })));
    }
  });
  const pins = [], { x: tx, y: ty, r: trayR } = spec.tray;
  const V = view ?? { x0: 0, y0: 0, x1: spec.W, y1: spec.H };
  const pr = 25 * k;
  const flagFs = Math.min(60 * k, Math.max(25 * k * (spec.vertical ? 1.14 : 1), flagMin)), flagW = textW(FLAG, flagFs) * 0.94 + flagFs * 2.1, flagH = flagFs * 1.62, starW = flagFs * 1.4 + pr;      // el cartel «★ ¡Emblema!», que sale de la chapa hacia un lado (y su ancho si solo cabe la estrella)
  options.forEach((o, i) => {
    const c = cs[i], R = hole[i], dist = R + pr + 17 * k, prev = spec.cells[o.path[o.path.length - 2] ?? from];
    // la chapa prueba ocho lados y se queda con el que menos tapa
    let best = null;
    for (const [n, deg] of [0, 180, 270, 90, 315, 45, 225, 135].entries()) for (const [side, fit] of o.emblem ? [[1, 1], [-1, 1], [1, 0.84], [-1, 0.84], [1, 0], [-1, 0]] : [[0, 1]]) {      // el cartel, a un lado o a otro; si no cabe sin tapar nada, algo menor, y si tampoco (fit 0), solo la estrella
      const x = c.x + Math.sin(deg * RAD) * dist, y = c.y - Math.cos(deg * RAD) * dist, b = boxAt(x, y, pr * 2 + 8, pr * 2 + 8);
      let cost = n * 0.7 + outside(boxAt(x, y, pr * 2 + 26 * k, pr * 2 + 26 * k), spec, 6) * 40;
      for (const st of spec.stations) cost += boxHit(b, st.label.box) * 0.05 + ringHit(x, y, pr, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size) * 0.8) * 0.25;
      for (const a of avoid) cost += boxHit(b, a) * 0.03;
      cs.forEach((o2, j) => { if (j !== i) cost += ringHit(x, y, pr + 6, o2.x, o2.y, hole[j]) * 3; });
      for (const p of pins) cost += ringHit(x, y, pr + 6, p.x, p.y, pr) * 3;
      for (const o2 of spec.cells) if (o2 !== c) cost += ringHit(x, y, pr, o2.x, o2.y, o2.r) * (o2 === prev ? 0.9 : o2.star ? 0.5 : 0.22);
      cost += ringHit(x, y, pr, tx, ty, trayR) * 0.5;
      for (const p of pins) if (p.flag) cost += circleHit(p.flag, x, y, pr + 6) * 3;
      const fw = fit ? flagW * fit : starW, flag = side ? boxAt(x + side * (pr * 0.4 + fw / 2), y, fw, flagH * (fit || 1)) : null;
      // lo que no puede pasar: quedar ilegible (menos de unos 11 px), salirse de lo que se ve o pisar otro destino, otra letra u otro cartel
      if (flag && ((fit && flagFs * fit < flagMin * 0.7) || flag.x0 < V.x0 + 2 || flag.y0 < V.y0 + 2 || flag.x1 > V.x1 - 2 || flag.y1 > V.y1 - 2 || cs.some((o2, j) => j !== i && circleHit(flag, o2.x, o2.y, hole[j])) || pins.some((p) => circleHit(flag, p.x, p.y, pr) || (p.flag && (boxHit(flag, p.flag) || circleHit(p.flag, x, y, pr)))))) cost += 150;
      if (flag) {      // el cartel tampoco tapa destinos, letras, rótulos ni la ficha que juega
        cost += (Math.max(0, V.x0 + 8 - flag.x0) + Math.max(0, V.y0 + 8 - flag.y0) + Math.max(0, flag.x1 - V.x1 + 8) + Math.max(0, flag.y1 - V.y1 + 8)) * 8 + (side < 0 ? 0.5 : 0) + (fit ? (fit < 1 ? 6 : 0) : 120) + circleHit(flag, tx, ty, trayR) * 0.5;
        cs.forEach((o2, j) => { cost += circleHit(flag, o2.x, o2.y, hole[j] + 11 * k) * 4; });
        for (const st of spec.stations) cost += boxHit(flag, st.label.box) * 0.03 + circleHit(flag, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size) * 0.8) * 0.25;
        for (const a of avoid) cost += boxHit(flag, a) * 0.02;
        for (const p of pins) cost += circleHit(flag, p.x, p.y, pr + 4) * 3 + (p.flag ? boxHit(flag, p.flag) * 0.05 : 0);
        for (const o2 of spec.cells) if (o2 !== c) cost += circleHit(flag, o2.x, o2.y, o2.r) * 0.12;
      }
      if (!best || cost < best.cost) best = { x, y, deg, cost, side, fit, fw, flag };
    }
    pins.push(best);
    const steps = `${o.path.length} ${o.path.length === 1 ? 'paso' : 'pasos'}`, halo = K?.memo(`halo${Math.round(R)}`, () => K.d.rad([[0, '#FFD23F', 0], [f(R / (R + 40 * k) - 0.03), '#FFD23F', 0], [f(R / (R + 40 * k)), '#FFE680', 0.95], [1, '#FFB020', 0]], 0.5, 0.5, 0.5));
    over.push(g({ transform: tr(c.x, c.y), class: 'tb-target', 'data-target': o.id, role: 'button', tabindex: 0, 'aria-label': `${many ? `Opción ${LETTERS[i]}: ` : ''}ir a ${cellName(c)}${twins[o.id] ? `, ${twins[o.id]}` : ''}${o.emblem ? `. ¡Emblema!${o.stop ? ' Te queda de paso y puedes parar' : ''}` : ''} (${steps})` }, [
      halo ? C(0, 0, R + 40 * k, halo) : null,
      C(0, 0, R + 17 * k, null, stroke('#FFE066', 5, { class: 'tb-ping' })),
      C(0, 0, R, null, stroke('#2A1A00', 16, { opacity: 0.75 })),
      C(0, 0, R, null, stroke('#FFFFFF', 9, { class: 'tb-target__ring' })),
      C(0, 0, R + 7.5, null, stroke('#FFD23F', 4)),
      C(0, 0, R + 10, '#FFFFFF', { opacity: 0.001 }),
      g({ transform: `rotate(${best.deg})`, class: 'tb-pin' }, [g({ class: 'tb-bounce' }, [
        P(`M${f(-17 * k)} ${f(-dist + pr * 0.4)}L0 ${f(-R - 4)}L${f(17 * k)} ${f(-dist + pr * 0.4)}Z`, '#FFD23F', stroke('#3B2500', 3.4)),
        g({ transform: `translate(0 ${f(-dist)}) rotate(${-best.deg})` }, [
          best.side ? g({ class: 'tb-flag', transform: tr(best.side * (pr * 0.4 + best.fw / 2), 0, best.fit || 1) }, best.fit ? [
            box(-flagW / 2, -flagH / 2, flagW, flagH, flagH / 2, '#3B2500', stroke('#FFD23F', 3.4)),
            P(starD(best.side * pr * 0.3 - flagW * 0.36, 0, flagFs * 0.5, flagFs * 0.23, 5), '#FFD23F'),
            text(best.side * pr * 0.3 + flagFs * 0.52, flagFs * 0.35, FLAG, flagFs, '#FFF6CF'),
          ] : [
            box(-starW / 2, -flagH / 2, starW, flagH, flagH / 2, '#3B2500', stroke('#FFD23F', 3.4)),
            P(starD(best.side * pr * 0.3, 0, flagFs * 0.62, flagFs * 0.28, 5), '#FFD23F'),
          ]) : null,
          C(0, 2.5 * k, pr, '#3B2500', { opacity: 0.55 }), C(0, 0, pr, '#FFD23F', stroke('#3B2500', 3.4)), C(0, 0, pr - 5.5 * k, '#FFFBE0'),
          many ? text(0, pr * 0.37, LETTERS[i], pr * 1.12, '#4A2E00', { 'font-weight': 700 }) : P(starD(0, 0, pr * 0.62, pr * 0.28, 5), '#E08A00', stroke('#7A4B00', 1.6)),
        ]),
      ])]),
    ]));
  });
  return { under, over };
}
/**
 * El número que hace falta, junto a su casilla y ANTES de tirar: una cara de dado dorada con la cifra (o «4+», si vale ese y los que siguen).
 * Prueba los sitios de alrededor y se queda con el que menos tapa: ni planetas, ni rótulos, ni casillas, ni fichas.
 * @param {Array<{ id:number, faces:string[], all:number[] }>} list   @param {Array} avoid  cajas de fichas y etiquetas   @param {number} s  lo que crece (cámara, mapa de pie)
 */
export function wishNodes(spec, list, avoid, s = 1) {
  const k = spec.k * s, H = 62 * k, done = [];
  return list.map(({ id, faces, all }) => {
    const c = spec.cells[id], wide = faces.map((t) => H * (t.length > 1 ? 1.35 : 1)), W = wide.reduce((a, b) => a + b, 0) + (faces.length - 1) * 5 * k;
    let best = null;
    for (let n = 0; n < 16; n++) for (const far of [0, 0.5]) {
      const a = n / 16 * TAU, reach = Math.abs(Math.cos(a)) * W / 2 + Math.abs(Math.sin(a)) * H / 2, d = c.r + (c.star ? 26 : 13) * spec.k + reach + far * H, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d, b = boxAt(x, y, W + 6 * k, H + 10 * k);
      let cost = far * 9 + outside(b, spec, 4) * 40 + (Math.sin(a) > 0 ? 1.5 : 0);
      for (const st of spec.stations) cost += boxHit(b, st.label.box) * 0.05 + circleHit(b, st.planet.x, st.planet.y, bodyR(st.pack, st.planet.size) * 0.86) * 0.6;
      for (const o of spec.cells) cost += circleHit(b, o.x, o.y, o.r) * (o === c ? 2 : 0.35);
      for (const o of avoid) cost += boxHit(b, o) * 0.02;
      for (const o of [...done, ...(spec.signs ?? []).map((g0) => boxAt(g0.x, g0.y, g0.w, g0.h))]) cost += boxHit(b, o) * 0.05;
      cost += circleHit(b, spec.tray.x, spec.tray.y, spec.tray.r) * 0.6;
      if (!best || cost < best.cost) best = { x, y, b, cost };
    }
    done.push(best.b);
    const { x, y } = best, deg = Math.atan2(c.y - y, c.x - x) / RAD, tip = Math.hypot(c.x - x, c.y - y) - c.r - 3 * spec.k;
    let at = -W / 2;
    return g({ class: 'tb-wish', transform: tr(x, y), 'data-wish': all.join(' '), 'data-cell': id }, [g({ class: 'tb-wish__pop' }, [g({ class: 'tb-wish__beat' }, [
      g({ transform: `rotate(${f(deg)})` }, [P(`M0 ${f(-13 * k)}L${f(Math.max(tip, H * 0.62))} 0L0 ${f(13 * k)}Z`, '#FFD23F', stroke('#3B2500', 3.6 * k))]),
      ...faces.map((t, i) => { const w = wide[i], x0 = at; at += w + 5 * k; return g(null, [box(x0, -H / 2 + 5 * k, w, H, 15 * k, '#7A4B00'), box(x0, -H / 2, w, H, 15 * k, '#FFD23F', { ...stroke('#3B2500', 3.6 * k), class: 'tb-wish__face' }), box(x0 + 5 * k, -H / 2 + 5 * k, w - 10 * k, H - 10 * k, 11 * k, '#FFFBE0'), text(x0 + w / 2, H * 0.27, t, H * 0.74, '#3B2500', { 'font-weight': 700 })]); }),
    ])])]);
  });
}
/** Arco del túnel entre dos remolinos (se comba hacia fuera del mapa). Un mapa puede dar el suyo exportando tunnelD(spec, A, B). */
function tunnelD(L, A, B) {
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, dx = mx - L.cx, dy = my - L.cy, m = Math.hypot(dx, dy) || 1, bow = 250 * L.k;
  return `M${f(A.x)} ${f(A.y)}Q${f(mx + dx / m * bow)} ${f(my + dy / m * bow)} ${f(B.x)} ${f(B.y)}`;
}
const tunnelOf = (spec, A, B) => mapOf(spec).tunnelD?.(spec, A, B) ?? tunnelD(spec, A, B);

/**
 * El tablero de una partida.
 * Son tres lienzos SVG apilados con el mismo viewBox: el FIJO (cielo, sendero, casillas: no se anima nunca, se pinta una
 * vez), el VIVO (lo poco que se mueve: la Gran Estrella, remolinos, planetas, bichos) y el de JUEGO (pistas, dado,
 * fichas, etiquetas, cintas de los planetas y efectos). El fijo, el vivo y los rótulos de las estaciones los pinta el
 * mapa de `spec.mapa` (su paint()); lo demás es de aquí. Los métodos de movimiento devuelven promesas; con «menos
 * movimiento» van directos al resultado. Al salir de la pantalla hay que llamar a destroy().
 *
 * QUIÉN MANDA: el tablero LEE player.cell (al crear las fichas y cada vez que se llama a place()) y no lo escribe nunca.
 * Durante move() y warp() lleva su propia posición en pantalla, así que da igual si a medias llega una corrección del
 * servidor: quien lleva la partida fija player.cell al acabar y, si el resultado no era el esperado, llama a place().
 *
 * @param {object} spec   boardSpec() (el mapa de spec.mapa tiene que estar cargado: loadMap())
 * @param {{title?:string, surprise?:boolean}} o   surprise: con la sorpresa del mapa encendida (./sorpresas/): lo que ella mueve no se pinta en el
 *   lienzo fijo, sino aparte y suelto (`board.loose`, lo que devuelva el mapa en paint())
 * @returns {HTMLDivElement & {
 *   spec, setSpec(spec), setTokens(players), place(o?), setTurn(i), setTagScale(n), setLit(from, options, onPick), clearLit(), setWish(list), hitWish(...n),
 *   move(i, path), warp(i), comet(i), roll(n), setDice(n|null), setGates(open), setLiveStation(packId|null), setOwned(packIds),
 *   starArrive(i), burst(cellId, colors?), pointOf(cellId), pause(on), destroy(), onRoll,
 *   loose, paints, tokenAt(i), spotsAt(cells), lift(i, host), land(cells) }}   (lo de esta línea es para las sorpresas)
 */
export function boardEl(spec, { title = null, surprise = false } = {}) {
  let L = spec;                                                     // setSpec() lo cambia por otro con los mismos sitios
  const look = mapOf(L), vb = `0 0 ${L.W} ${L.H}`, k = L.k;
  title ??= `Tablero de El Gran Viaje: ${look.name}`;
  const canvas = (cls, t) => { const d = defs(), s = root(vb, { title: t, cls }); s.appendChild(d.el); return { s, K: kit(d) }; };
  const bg = canvas('tb-board__bg', title), live = canvas('tb-board__live'), top = canvas('tb-board__top');
  // el lienzo de juego lleva botones (casillas iluminadas y dado): los lectores de pantalla tienen que poder entrar
  top.s.removeAttribute('aria-hidden'); top.s.setAttribute('role', 'group'); top.s.setAttribute('aria-label', `${look.name}: fichas, casillas a las que puedes ir y dado`);
  const el0 = h('div', { class: `tb-board${L.vertical ? ' tb-board--v' : ''} tb-mapa-${L.mapa}`, 'data-mapa': L.mapa }, [bg.s, live.s, top.s]);
  el0.style.setProperty('--tb-ratio', `${L.W} / ${L.H}`);
  const tray = { x: L.tray.x, y: L.tray.y, r: L.tray.r }, star = L.cells[L.star];
  const ac = new AbortController();
  let dead = false, spinTimer = 0;

  // ───── lienzo fijo y lienzo vivo: los pinta el mapa ─────
  const art = look.paint(L, { fixed: bg.K, live: live.K, top: top.K }, { surprise });
  bg.s.appendChild(g(null, art.fixed));
  live.s.appendChild(g(null, art.live));

  // ───── lienzo de juego ─────
  const layers = { marks: g({ class: 'tb-l-marks' }), under: g({ class: 'tb-l-under' }), hints: g({ class: 'tb-l-hints' }), ride: g({ class: 'tb-l-ride' }), tokens: g({ class: 'tb-l-tokens' }), tags: g({ class: 'tb-l-tags' }), names: g({ class: 'tb-l-names' }, art.names), wish: g({ class: 'tb-l-wish', 'aria-hidden': 'true' }), targets: g({ class: 'tb-l-targets' }), air: g({ class: 'tb-l-air' }), fx: g({ class: 'tb-l-fx' }) };      // marks, ride y air: lo de la sorpresa (en el suelo, entre las fichas y por encima de todo)
  const die = diceNodes(top.K), dieWrap = g({ transform: tr(tray.x, tray.y - 6 * k, 1.02 * (L.tray.s ?? k)), class: 'tb-l-dice' }, [g({ class: 'tb-dice__fly' }, [die.node])]);
  const trayBtn = g({ transform: tr(tray.x, tray.y), class: 'tb-tray', role: 'button', tabindex: -1, 'aria-label': 'Tirar el dado', 'aria-disabled': 'true' }, [
    C(0, 0, tray.r + 16, null, stroke('#FFE066', 5, { class: 'tb-ping tb-tray__ping' })),
    C(0, 0, tray.r + 6, '#FFFFFF', { opacity: 0.001 }),
  ]);
  top.s.appendChild(g(null, [layers.marks, layers.under, layers.hints, trayBtn, dieWrap, layers.ride, layers.tokens, layers.names, layers.wish, layers.tags, layers.targets, layers.air, layers.fx]));
  die.set(1, { medal: false });

  let players = [], tokens = [], tags = [], turn = -1, onPick = null, moving = -1, spots = [], tagBoxes = [], choosing = false, at = [], tagAt = [], up = new Set(), big = 1, wish = [];      // at: la casilla en la que se VE cada ficha · big: lo que crecen las etiquetas · up: las que van subidas en la sorpresa
  const TS = L.tokenScale ?? (L.vertical ? 1.14 : 1);                // las fichas, algo mayores en el mapa de pie (o lo que diga el mapa)
  // quien tiene el turno va grande y delante; las demás, más pequeñas (y encogen un poco más cuantas más comparten casilla)
  const SC_TURN = [1.22, 1.12, 1.06, 1, 0.96, 0.92], SC_REST = [0.84, 0.8, 0.76, 0.72, 0.68, 0.66];
  const animate = (node, frames, opts) => (calm() || dead ? Promise.resolve() : node.animate(frames, opts).finished.catch(() => {}));
  // lo que las etiquetas de las fichas no deben tapar: los carteles de las puertas y las cintas de los planetas
  const fixedBoxes = [...(L.signs ?? []).map((sg) => ({ box: boxAt(sg.x, sg.y, sg.w, sg.h), w: 1.5 })), ...L.stations.map((st) => ({ box: st.label.box, w: 2 }))];

  /**
   * Sitio de cada ficha: sola, en el centro de su casilla; si la comparte, en fila (la del turno, mayor). Un mapa con la
   * salida apretada puede pedir dos filas cuando son cuatro o más: `crowd: { rows: 2, dx?, dy? }` (hacia dónde se corre el grupo).
   */
  function tokenSpots(at, up) {
    const out = [], groups = new Map();
    players.forEach((_, i) => { if (i !== moving && !up.has(i)) (groups.get(at[i]) ?? groups.set(at[i], []).get(at[i])).push(i); });
    for (const [cell, list] of groups) {
      const c = L.cells[cell], n = list.length, ti = list.indexOf(turn);
      if (n === 1) { out[list[0]] = { x: c.x, y: c.y, sc: TS * (ti === 0 ? SC_TURN : SC_REST)[0] }; continue; }
      if (choosing && ti >= 0) {   // mientras se elige destino, las compañeras de casilla se recogen detrás de la que juega: no tapan las casillas vecinas
        const rest = list.filter((i) => i !== turn), m = rest.length, gap = m === 1 ? 0 : Math.min(46, 104 / (m - 1));
        out[turn] = { x: c.x, y: c.y, sc: TS * SC_TURN[0] };
        rest.forEach((i, j) => { out[i] = { x: c.x + ((j - (m - 1) / 2) * gap + (m === 1 ? 44 : 0)) * TS, y: c.y - 30 * TS, sc: TS * 0.6, hush: true, back: true }; });
        continue;
      }
      if (L.crowd?.rows === 2 && n >= 4) {      // dos filas: detrás, la mitad que espera; delante, la que juega con las demás
        if (ti >= 0) { list.splice(ti, 1); list.push(turn); }
        const back = list.slice(0, Math.floor(n / 2)), front = list.slice(back.length), cx = c.x + (L.crowd.dx ?? 0), cy = c.y + (L.crowd.dy ?? 0);
        if (ti >= 0) { front.pop(); front.splice(Math.floor(front.length / 2), 0, turn); }
        for (const [row, y, s0] of [[back, cy - 56 * TS, 0.62], [front, cy + 6 * TS, 0.7]]) {
          const sc = row.map((i) => TS * (i === turn ? 1 : s0)), wd = sc.map((s) => 94 * s), total = wd.reduce((a, b) => a + b, 0);
          let x = Math.min(L.W - total - 8, Math.max(8, cx - total / 2));
          row.forEach((i, j) => { out[i] = { x: x + wd[j] / 2, y: y + (i === turn ? 10 : 0), sc: sc[j] }; x += wd[j]; });
        }
        continue;
      }
      if (ti >= 0) { list.splice(ti, 1); list.splice(Math.floor(n / 2), 0, turn); }      // la que juega, en el centro de la fila
      const sc = list.map((i) => TS * (i === turn ? SC_TURN : SC_REST)[Math.min(5, n - 1)]);
      const wd = sc.map((s) => 94 * s), total = wd.reduce((a, b) => a + b, 0);
      let x = Math.min(L.W - total - 8, Math.max(8, c.x - total / 2));
      list.forEach((i, j) => { out[i] = { x: x + wd[j] / 2, y: c.y + (n > 2 && Math.abs(j - (n - 1) / 2) < 0.6 ? 9 : 0) * sc[j], sc: sc[j] }; x += wd[j]; });
    }
    for (const i of up) { const c = L.cells[at[i]]; out[i] = { x: c.x, y: c.y, sc: TS * SC_REST[0], hush: true, back: true }; }
    if (moving >= 0) { const c = L.cells[at[moving]]; out[moving] = { x: c.x, y: c.y, sc: TS * (moving === turn ? SC_TURN[0] : SC_REST[0]) }; }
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
      const s = S[i], ls = TS * big * (i === turn ? 1 : 0.88), w = tags[i].w * ls, hh = 31 * ls, d = s.sc, y0 = 16 * d + hh / 2;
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
  /** Lo que oye un lector de pantalla al pasar por una ficha: de quién es, dónde está y si le toca. */
  const nameToken = (i) => { const c = L.cells[at[i]]; tokens[i].setAttribute('aria-label', `${players[i].name}: ${c.id === L.start ? 'en la salida' : `en ${c.kind === 'planet' ? 'una casilla de ' : ''}${cellName(c)}`}${i === turn ? '. Es su turno' : ''}`); };
  const setT = (node, x, y, sc) => { node.style.transform = `translate(${f(x)}px, ${f(y)}px) scale(${f(sc * 100) / 100})`; };
  /** Lo que sabe la partida: cada ficha, a la casilla de su jugador (menos la que está viajando). */
  function place(o = {}) { players.forEach((p, i) => { if (i !== moving) at[i] = p.cell; }); arrange(o); }
  /** Recoloca lo que se ve, sin preguntar a la partida. */
  function arrange({ instant = false } = {}) {
    if (!tokens.length) return;
    spots = tokenSpots(at, up); const T = tagSpots(spots); tagBoxes = T.map((t) => t.box); tagAt = T;
    tokens.forEach((t, i) => { t.classList.toggle('is-instant', instant); tags[i].node.classList.toggle('is-instant', instant); tags[i].node.classList.toggle('is-hush', !!spots[i].hush); if (!up.has(i)) setT(t, spots[i].x, spots[i].y, spots[i].sc); setT(tags[i].node, T[i].x, T[i].y, T[i].sc); nameToken(i); });
    if (instant) { void top.s.getBoundingClientRect(); tokens.forEach((t, i) => { t.classList.remove('is-instant'); tags[i].node.classList.remove('is-instant'); }); }
    // de atrás adelante: las de más abajo tapan a las de arriba, y la del turno queda encima
    const order = players.map((_, i) => i).filter((i) => !up.has(i)).sort((a, b) => (a === turn || a === moving) - (b === turn || b === moving) || !!spots[b].back - !!spots[a].back || spots[a].y - spots[b].y || a - b);
    if (order.some((i, n) => layers.tokens.children[n] !== tokens[i])) order.forEach((i) => { layers.tokens.appendChild(tokens[i]); layers.tags.appendChild(tags[i].node); });
  }
  /** Durante un viaje solo se recoloca la ficha que se mueve (y su etiqueta, debajo). */
  function placeOne(i) {
    const c = L.cells[at[i]], sc = TS * (i === turn ? SC_TURN[0] : SC_REST[0]), ls = TS * big * (i === turn ? 1 : 0.88);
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
  const refit = () => { if (dead || !tags.length || !top.s.isConnected) return; tags.forEach((t) => t.fit()); arrange({ instant: true }); };
  const off = (i) => dead || !tokens[i];      // ¿ya no hay tablero (o ficha) que mover? Se puede salir a media jugada

  Object.assign(el0, {
    spec, layers, tray,
    /** Callback del dado del tablero: se llama al pulsar la bandeja cuando está activa (setDice(null)). */
    onRoll: null,
    /** Cajas del mapa que los números que hacen falta no deben tapar (la palanca del tren): las pone la sorpresa. */
    avoid: [],
    /** Crea las fichas. players: [{ name, avatar, color, shape, cell }] (el tablero lee `cell`; no lo escribe). */
    setTokens(list) {
      players = list; at = players.map((p) => p.cell); up.clear();
      tokens = players.map((p, i) => g({ class: 'tb-token', 'data-player': i, role: 'img' }, [tokenNodes(top.K, p, { label: false })]));
      tags = players.map((p, i) => { const t = tagNodes(p); t.node = g({ class: 'tb-tag', 'data-player': i, 'aria-hidden': 'true' }, [t.node]); return t; });
      layers.tokens.replaceChildren(...tokens); layers.tags.replaceChildren(...tags.map((t) => t.node));
      tags.forEach((t) => t.fit());
      place({ instant: true });
      document.fonts?.ready?.then(refit);          // con la fuente ya cargada, las etiquetas se miden otra vez
      return el0;
    },
    place,
    // ───── para las sorpresas (./sorpresas/): mueven ellas las fichas y el tablero sabe dónde quedan ─────
    /** Lo que el mapa ha dejado suelto para su sorpresa (null si está apagada). */
    loose: art.loose ?? null,
    /** Las cajas de pinturas de los lienzos que se mueven. */
    paints: { live: live.K, top: top.K },
    /** El mismo mapa con otras cosas en las casillas (specAt(): los sitios y los enlaces no cambian): pistas, nombres y movimientos usan este. */
    setSpec(next) { if (next !== L) { L = el0.spec = next; if (tokens.length) players.forEach((_, i) => nameToken(i)); } return el0; },
    /** Una ficha: { player, node, tag, hop, cell, spot: { x, y, sc } } (su nodo, su etiqueta, lo que salta, la casilla en la que se ve y su sitio en el mapa; tagSpot, el de la etiqueta). */
    tokenAt: (i) => (off(i) ? null : { player: players[i], node: tokens[i], tag: tags[i].node, hop: parts(i).hop, cell: at[i], spot: spots[i], tagSpot: tagAt[i] }),
    /** Dónde quedarían todas las fichas si estuvieran en esas casillas (una por jugador): [{ x, y, sc }]. No mueve nada. */
    spotsAt: (cells) => tokenSpots(cells, new Set()),
    /** La ficha i deja su casilla y se cuelga de `host` (un grupo del lienzo de juego): va subida hasta que se llame a land(). */
    lift(i, host) { if (off(i)) return el0; up.add(i); tags[i].node.classList.add('is-hush'); tokens[i].classList.add('is-up'); host.appendChild(tokens[i]); return el0; },
    /** Baja a las que van subidas y deja cada ficha en su casilla de `cells` (una por jugador), sin preguntar a la partida. */
    land(cells) { if (dead) return el0; up.clear(); at = players.map((_, i) => cells[i] ?? at[i]); tokens.forEach((t) => t.classList.remove('is-up')); arrange({ instant: true }); return el0; },
    /** Agranda las etiquetas con los nombres (1 = lo normal): la cámara lo ajusta para que su letra no baje de un tamaño legible. */
    setTagScale(n) { if (Math.abs(n - big) > 0.02) { big = n; arrange({ instant: true }); if (wish.length) el0.setWish(wish); } return el0; },
    /** Marca de quién es el turno (su ficha crece, se enciende su peana de luz y pasa delante). */
    setTurn(i) { turn = i; tokens.forEach((t, j) => { t.classList.toggle('is-turn', j === i); tags[j].node.classList.toggle('is-turn', j === i); }); arrange(); return el0; },
    /**
     * Ilumina las casillas a las que se puede ir (el resto del mapa se apaga) y avisa con pick(id) cuando se elige una
     * (clic, toque o Intro). Las opciones llevan letra en el orden recibido: la primera es la «A»; donde se juega un
     * emblema (`emblem`, lo pone reachable()), el cartel «¡Emblema!». flag: su letra mínima, en unidades del mapa, y view: lo que se ve
     * del mapa (cam.view()), para las pantallas pequeñas.
     */
    setLit(from, options, pick, { flag = 0, view = null } = {}) {
      onPick = pick; choosing = true; arrange();
      const hn = hintNodes(L, from, options, { K: top.K, flag, view, avoid: turn >= 0 && spots[turn] ? [domeBox(spots[turn]), tagBoxes[turn]] : [] });
      layers.hints.replaceChildren(...hn.under); layers.targets.replaceChildren(...hn.over);
      top.s.classList.add('is-choosing'); el0.classList.add('is-choosing');
      return el0;
    },
    /** El número que hace falta en cada sitio al que apetece llegar, junto a su casilla (wishNodes()). Vacía, se quitan. */
    setWish(list = []) {
      wish = list;
      layers.wish.replaceChildren(...(list.length ? wishNodes(L, list, players.flatMap((_, i) => (spots[i] ? [domeBox(spots[i]), tagBoxes[i]] : [])).concat(el0.avoid).filter(Boolean), Math.min(1.5, TS * Math.max(1, big))) : []));
      return el0;
    },
    /** Ha salido el dado: se encienden los que se han clavado y los demás se apagan. Devuelve las casillas clavadas. */
    hitWish(...numbers) {
      const hit = [];
      layers.wish.querySelectorAll('.tb-wish').forEach((w) => { const on = numbers.some((n) => w.dataset.wish.split(' ').includes(String(n))); w.classList.toggle('is-hit', on); w.classList.toggle('is-out', !on); if (on) hit.push(+w.dataset.cell); });
      return hit;
    },
    clearLit() { onPick = null; layers.hints.replaceChildren(); layers.targets.replaceChildren(); top.s.classList.remove('is-choosing'); el0.classList.remove('is-choosing'); if (choosing) { choosing = false; arrange(); } return el0; },
    /** Resalta el destino `id` (o ninguno): el botón de fuera y la casilla del mapa se encienden a la vez. */
    setHot(id) { layers.targets.querySelectorAll('.tb-target').forEach((t) => t.classList.toggle('is-hot', +t.dataset.target === id)); return el0; },
    /** Mueve la ficha i por las casillas de `path`, saltando de una en una (cada salto empieza cuando acaba el anterior). */
    async move(i, path, { ms = 340 } = {}) {
      if (off(i)) return;
      const { color } = players[i], { hop, shadow } = parts(i), quick = calm();
      moving = i; arrange();
      for (const id of path) {
        if (dead) return;
        at[i] = id; placeOne(i);
        if (quick) await wait(60);
        else {
          animate(shadow, [{ transform: 'scale(1)', opacity: 0.55 }, { transform: 'scale(0.6)', opacity: 0.25, offset: 0.45 }, { transform: 'scale(1)', opacity: 0.55 }], { duration: ms });
          await animate(hop, [{ transform: 'translateY(0) scale(1, 1)' }, { transform: 'translateY(-40px) scale(0.96, 1.05)', offset: 0.45 }, { transform: 'translateY(0) scale(1.07, 0.92)', offset: 0.9 }, { transform: 'translateY(0) scale(1, 1)' }], { duration: ms, easing: 'ease-out' });
        }
        if (dead) return;
        press(id); ring(xy(id).x, xy(id).y, color, xy(id).r * 0.8);
      }
      moving = -1; arrange();
      await wait(quick ? 0 : 220);
    },
    /** Agujero de gusano: el remolino se traga la ficha i, que sale disparada por su pareja. */
    async warp(i) {
      if (off(i)) return;
      const c = L.cells[at[i]], m = L.cells[c.mate], [col] = WORM_COLORS[c.pair], { body } = parts(i);
      const arc = P(tunnelOf(L, c, m), null, stroke(col, 30, { opacity: 0.2 })), dots = P(tunnelOf(L, c, m), null, stroke('#FFFFFF', 9, { 'stroke-dasharray': '0.1 20', class: 'tb-march' })), tun = g({ class: 'tb-tunnel' }, [arc, P(tunnelOf(L, c, m), null, stroke(col, 14, { 'stroke-dasharray': '0.1 20' })), dots]);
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
      if (dead) return;
      at[i] = c.mate; arrange({ instant: true });
      tags[i].node.classList.remove('is-away');
      ring(m.x, m.y, col, m.r); burst(m.x, m.y, [col, '#FFFFFF', '#FFE066'], 14, 130); press(m.id);
      await animate(body, [{ transform: 'scale(0.04) rotate(-620deg)', opacity: 0.2 }, { transform: 'scale(1.18) rotate(0deg)', opacity: 1, offset: 0.8 }, { transform: 'scale(1) rotate(0deg)', opacity: 1 }], { duration: 640, easing: 'ease-out', fill: 'forwards' });
      if (dead) return;
      body.getAnimations().forEach((a) => a.cancel());
      tun.remove();
    },
    /** Cometa: cruza el cielo por encima de la ficha i y le deja una estela de chispas (tira otra vez). */
    async comet(i) {
      if (off(i)) return;
      const c = L.cells[at[i]];
      ring(c.x, c.y, '#7BE7F7', c.r); burst(c.x, c.y - 60, ['#7BE7F7', '#FFFFFF', '#FFF3B0'], 16, 150);
      if (calm() || dead) return;
      const grad = top.K.memo('cometfx', () => top.K.d.lin([[0, '#FFFFFF', 1], [0.3, '#7BE7F7', 0.8], [1, '#7BE7F7', 0]], 1, 0, 0, 0));
      const cm = g(null, [P('M0 -14L-330 -3L-330 3L0 14Z', grad), C(0, 0, 44, top.K.glow('#BDF0FF', 0.9)), C(0, 0, 19, '#FFFFFF'), C(0, 0, 19, null, stroke('#7BE7F7', 4))]), w = g({ transform: `translate(${f(c.x)} ${f(c.y - 70)}) rotate(-24)` }, [cm]);
      layers.fx.appendChild(w);
      await cm.animate([{ transform: 'translateX(-760px)', opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { transform: 'translateX(760px)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.4,0,.6,1)' }).finished.catch(() => {});
      w.remove();
    },
    /** Deja el dado en la bandeja con un valor (y su medalla; sin ella si nadie ha tirado) o, con null, listo para tirar (la bandeja se vuelve botón). */
    setDice(n, { medal = true } = {}) {
      const ready = n == null;
      trayBtn.classList.toggle('is-ready', ready); trayBtn.setAttribute('aria-disabled', String(!ready)); trayBtn.setAttribute('tabindex', ready ? 0 : -1);
      dieWrap.classList.toggle('is-ready', ready);
      if (ready) die.node.classList.remove('has-medal'); else die.set(n, { medal });
      return el0;
    },
    /**
     * Tirada: el dado salta de la bandeja, rueda por encima del mapa y cae con un aplastón; entonces el número sale
     * GIGANTE un instante (se lee desde el fondo del aula) y se recoge en su medalla.
     */
    async roll(n) {
      if (dead) return;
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
    /** Qué emblemas tiene ya quien juega: sus estaciones descansan (los mapas marcan con data-pack lo que se mueve en cada una). */
    setOwned(ids = []) { live.s.querySelectorAll('[data-pack]').forEach((e) => e.classList.toggle('is-owned', ids.includes(e.dataset.pack))); return el0; },
    /** Llegada a la Gran Estrella: destellos y un estallido dorado alrededor del sol. */
    async starArrive(i) {
      if (dead) return;
      ring(star.x, star.y, '#FFE066', 120); burst(star.x, star.y, ['#FFE066', '#FFFFFF', '#FFB020', players[i]?.color ?? '#FF7AD9'], 26, 300);
      const sun = live.s.querySelector('.tb-sun');      // la Gran Estrella del mapa: un grupo con transform en su centro
      if (sun) await animate(sun, [{ transform: `translate(${f(star.x)}px, ${f(star.y)}px) scale(1)` }, { transform: `translate(${f(star.x)}px, ${f(star.y)}px) scale(1.22)`, offset: 0.4 }, { transform: `translate(${f(star.x)}px, ${f(star.y)}px) scale(1)` }], { duration: 900, easing: 'ease-in-out' });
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
      players = []; tokens = []; tags = []; at = []; up.clear();
    },
  });
  const pick = (ev) => { const t = ev.target.closest?.('[data-target]'); if (t && onPick) { onPick(+t.dataset.target); return true; } return false; };
  const rollNow = (ev) => { if (ev.target.closest?.('.tb-tray.is-ready')) { el0.onRoll?.(); return true; } return false; };
  top.s.addEventListener('click', (ev) => { pick(ev) || rollNow(ev); }, { signal: ac.signal });
  top.s.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && (pick(ev) || rollNow(ev))) ev.preventDefault(); }, { signal: ac.signal });
  return el0;
}

/**
 * Icono de casilla para leyendas y botones, con el aspecto del mapa. kind: 'planet' | 'station' | 'worm' | 'comet' | 'lumi' | 'star' | 'gate'.
 * @param {{pack?:object, pair?:string, n?:number, size?:number|null, title?:string, mapa?:string|object}} o
 *   pack: el planeta ('planet' y 'station') · pair: la pareja del remolino · n: emblemas que pide la puerta ('gate')
 *   mapa: id del mapa o su spec (por defecto, el estelar)
 */
export function cellIconEl(kind, { pack, pair = 'a', n, size = 40, title, mapa } = {}) {
  const d = defs(), K = kit(d), s = root('-56 -58 112 116', { size, title, cls: 'tb-cellicon' });
  s.appendChild(d.el);
  if (kind === 'planet' || kind === 'station') pack = tripPacks([pack ?? {}])[0];
  s.appendChild(g(null, mapOf(mapa).icon(K, kind, { pack, pair, n: n ?? pack?.n ?? 6 })));
  return s;
}
