// PREFABS MODULARES de niveles (3.0, fundación). Piezas reutilizables construidas con las ayudas de
// helpers.js: devuelven SIEMPRE una "pieza" { blocks, enemies, top, slots, mechanics?, ... } que se
// combina con merge(). Sin dependencias de Phaser (se usa también desde tools/check-levels.mjs).
// Contrato y ejemplos: docs/V3_SPEC.md §11.
//
//   const a = tower('wood', 1300, 3, { enemies: ['basic', null, 'bucket'] });
//   const b = bunker(1750, { enemies: ['helmet'] });
//   const lvl = { id: '2-4', …, ...merge(a, b, bridge('wood', 1400, 1650, a.top)) };   // → {blocks, enemies, mechanics, pickups}
//
// Convenciones:
//   - x = centro de la pieza; base = y de la superficie de apoyo (por defecto el suelo G = 800).
//   - top = y de la cara superior de la pieza (para apilar otra encima).
//   - slots = [{x, base}] sitios libres donde cabe un enemigo/objeto (foe(type, slot.x, slot.base)).
//   - opts.tag etiqueta TODOS los bloques (estructura con tag → secretos, objetos escondidos…).
//   - Todo cabe en x ∈ [1100, 2250] si el diseñador elige bien x; checkLevel(level) lo comprueba.
//
// Piezas (fundación): tower, fortress, bunker, platform, bridge, pyramidFort, wall, hut, coreCell.
// Piezas 3.0 (agente "mechanics"; cada una PROBADA 5 s sin moverse en data/levels/lab.js):
//   tallTower            torre muy alta y estable (base de piedra, pisos que se estrechan)
//   hangingPlatform      plataforma colgada de cuerdas que se cortan (+ enemigos encima)
//   wreckingBall         roca colgada de UNA cuerda: al cortarla cae sobre lo que haya debajo
//   pitBunker            búnker BAJO el nivel del suelo: foso + tapa rompible + enemigos dentro
//   platforms            varias plataformas estáticas de una vez
//   movingObstacle       obstáculo cinemático (sube y baja / va y viene) que estorba el tiro
//   shieldDome           cúpula de escudo + su generador (fuera = se rompe; dentro = se apaga con aciertos)
//   cores                contador de núcleos a partir de las celdas coreCell (o de puntos sueltos)
//   gloveTrap, boulderTrap, hiddenTnt      trampas: guante con muelle, rocas que caen, TNT disfrazado
//   gate, drawbridge     compuerta que sube / puente levadizo que baja, con su mecanismo por acierto
//   rotor, gravityField, collapsing, protectorLink    mecánicas de configuración como piezas
//   secretDoor           muro débil que esconde una entrada de camino alternativo
//   phase                agrupa piezas en una fase de level.phases
// Utilidades: merge, tagAll, shift, mirror, withTag.

import { G, T, post, beam, box, foe, frame, pyramid, seat } from './helpers.js';

const piece = (p = {}) => ({ blocks: [], enemies: [], slots: [], top: G, ...p });

/** Etiqueta todos los bloques de una pieza (devuelve la misma pieza) */
export function tagAll(p, tag) {
  if (tag) for (const b of p.blocks) b.tag = b.tag || tag;
  return p;
}
export const withTag = tagAll;

/** Desplaza una pieza (bloques, enemigos, slots, top) */
export function shift(p, dx = 0, dy = 0) {
  for (const b of p.blocks) {
    b.x += dx;
    b.y += dy;
  }
  for (const e of p.enemies) {
    e.x += dx;
    e.y += dy;
  }
  for (const s of p.slots || []) {
    s.x += dx;
    s.base += dy;
  }
  p.top += dy;
  return p;
}

/** Refleja una pieza respecto al eje vertical x = cx */
export function mirror(p, cx) {
  for (const b of p.blocks) {
    b.x = 2 * cx - b.x;
    if (b.angle) b.angle = -b.angle;
  }
  for (const e of p.enemies) e.x = 2 * cx - e.x;
  for (const s of p.slots || []) s.x = 2 * cx - s.x;
  return p;
}

/**
 * Une piezas → { blocks, enemies, mechanics, pickups, mechanisms, entrances, structures } listo para
 * `...merge(a, b)` dentro de un nivel (ponlo ANTES de tus propios campos: lo que escribas después gana).
 */
export function merge(...pieces) {
  const out = { blocks: [], enemies: [], mechanics: [], pickups: [], mechanisms: [], entrances: [], structures: [] };
  for (const p of pieces) {
    if (!p) continue;
    if (Array.isArray(p)) {
      out.blocks.push(...p); // lista suelta de bloques
      continue;
    }
    for (const k of Object.keys(out)) if (Array.isArray(p[k])) out[k].push(...p[k]);
  }
  return out;
}

/**
 * TORRE de `floors` pisos (marcos apilados). Fortaleza vertical / torre alta de precisión.
 * opts: { span=130, h=100 (alto de cada piso o lista por piso), mats (material por piso), enemies:
 *         [tipo|null por piso] (dentro de cada piso), roof: tipo de enemigo sentado en lo alto, tag }
 */
export function tower(m, x, floors = 2, opts = {}) {
  const p = piece();
  const span = opts.span || 130;
  let base = opts.base ?? G;
  for (let i = 0; i < floors; i++) {
    const h = Array.isArray(opts.h) ? opts.h[i] ?? 100 : opts.h || 100;
    const mat = (opts.mats && opts.mats[i]) || m;
    const f = frame(mat, x, base, span - i * (opts.taper ?? 0), h, { pw: opts.pw, bh: opts.bh });
    p.blocks.push(...f.blocks);
    const type = opts.enemies && opts.enemies[i];
    if (type) p.enemies.push(foe(type, x, base));
    else p.slots.push({ x, base });
    base = f.top;
  }
  p.top = base;
  if (opts.roof) {
    const s = seat(opts.roof, x, base, opts.roofM || 'wood');
    p.blocks.push(...s.blocks);
    p.enemies.push(s.enemy);
  } else p.slots.push({ x, base });
  return tagAll(p, opts.tag);
}

/**
 * FORTALEZA de varias celdas y pisos: `cols` celdas de ancho `cell` por piso; cada piso tiene una
 * celda menos (forma escalonada). opts: { cols=3, floors=2, cell=120, h=100, mats:[por piso],
 * enemies: [[tipos del piso 0], [piso 1]…] (null = hueco), tag }
 */
export function fortress(m, x, opts = {}) {
  const p = piece();
  const cols = opts.cols || 3;
  const floors = Math.min(opts.floors || 2, cols);
  const cell = opts.cell || 120;
  const h = opts.h || 100;
  let base = opts.base ?? G;
  for (let f = 0; f < floors; f++) {
    const n = cols - f;
    const mat = (opts.mats && opts.mats[f]) || m;
    const w = n * cell;
    const x0 = x - w / 2;
    for (let i = 0; i <= n; i++) p.blocks.push(post(mat, x0 + i * cell + (i === 0 ? T / 2 : i === n ? -T / 2 : 0), base, h));
    p.blocks.push(beam(mat, x, base - h, w));
    for (let i = 0; i < n; i++) {
      const cx = x0 + (i + 0.5) * cell;
      const type = opts.enemies && opts.enemies[f] && opts.enemies[f][i];
      if (type) p.enemies.push(foe(type, cx, base));
      else p.slots.push({ x: cx, base });
    }
    base -= h + T;
  }
  p.top = base;
  p.slots.push({ x, base });
  return tagAll(p, opts.tag);
}

/**
 * BÚNKER "subterráneo": dos taludes de tierra ESTÁTICOS e indestructibles y, entre ellos, una cámara
 * tapada con una losa rompible. Los enemigos de dentro solo se alcanzan rompiendo el techo (tiro
 * alto, explosión, perforadora…). opts: { width=220 (hueco), depth=110 (alto de la cámara), wall=70,
 * roofM='stone', roofH=T, enemies:[tipos], tag }
 */
export function bunker(x, opts = {}) {
  const p = piece();
  const width = opts.width || 220;
  const depth = opts.depth || 110;
  const wall = opts.wall || 70;
  const base = opts.base ?? G;
  const earth = (bx) => ({ m: 'stone', x: bx, y: base - depth / 2, w: wall, h: depth, static: true, invulnerable: true, texture: 'block_earth', tag: opts.wallTag || 'bunker-wall' });
  p.blocks.push(earth(x - width / 2 - wall / 2), earth(x + width / 2 + wall / 2));
  const roof = beam(opts.roofM || 'stone', x, base - depth, width + wall, opts.roofH || T);
  if (opts.tag) roof.tag = opts.tag;
  p.blocks.push(roof);
  const list = opts.enemies || [];
  list.forEach((type, i) => {
    const ex = x + (i - (list.length - 1) / 2) * Math.min(80, (width - 70) / Math.max(1, list.length - 1 || 1));
    p.enemies.push(foe(type, ex, base));
  });
  if (!list.length) p.slots.push({ x, base });
  p.top = base - depth - (opts.roofH || T);
  p.slots.push({ x, base: p.top });
  return p;
}

/** PLATAFORMA estática en el aire (escenario con varias plataformas). {blocks, top, slots} */
export function platform(x, y, w = 200, opts = {}) {
  const h = opts.h || T;
  const b = { m: opts.m || 'stone', x, y, w, h, static: true, invulnerable: opts.invulnerable !== false };
  if (opts.move) b.move = opts.move; // cinemática: {type:'linear', dx, dy, period} …
  if (opts.texture) b.texture = opts.texture;
  if (opts.tag) b.tag = opts.tag;
  const top = y - h / 2;
  return piece({ blocks: [b], top, slots: [{ x, base: top }] });
}

/**
 * PLATAFORMA COLGADA (estructura suspendida): tablón DINÁMICO que cuelga de dos cuerdas reales
 * (mecánica 'suspended', restricciones Matter). Un pájaro que cruza una cuerda la corta: la plataforma
 * bascula y lo de encima se cae. opts: { m='wood', h=T, tag (por defecto único), anchorY=-30 (por encima
 * de la pantalla; pon un valor > 0 para anclarla a algo visible), splay=20 (apertura de las cuerdas: más
 * = más estable), cuttable=true, enemies:[tipos] (sentados encima), crates:n (cajas a los lados) }
 */
export function hangingPlatform(x, y, w = 200, opts = {}) {
  const tag = opts.tag || `hang-${Math.round(x)}-${Math.round(y)}`;
  const h = opts.h || T;
  const b = { m: opts.m || 'wood', x, y, w, h, hang: true, tag };
  const top = y - h / 2;
  const p = piece({ blocks: [b], top });
  const splay = opts.splay ?? 20;
  const ay = opts.anchorY ?? -30;
  p.mechanics = [{ type: 'suspended', tag, anchors: [{ x: x - w / 2 + 12 - splay, y: ay }, { x: x + w / 2 - 12 + splay, y: ay }], cuttable: opts.cuttable !== false }];
  const list = opts.enemies || [];
  list.forEach((type, i) => {
    const ex = x + (i - (list.length - 1) / 2) * Math.min(90, (w - 80) / Math.max(1, list.length - 1 || 1));
    p.enemies.push(foe(type, ex, top));
  });
  if (!list.length) p.slots.push({ x, base: top });
  return p;
}

/**
 * BOLA DE DEMOLICIÓN: roca cuadrada colgada de UNA cuerda. Cortar la cuerda la deja caer sobre lo que
 * haya debajo. opts: { s=70 (lado), m='stone', anchorY=-30, tag, swing: px (la cuelga desplazada para
 * que se balancee como un péndulo; 0 = quieta) }
 */
export function wreckingBall(x, y, opts = {}) {
  const s = opts.s || 70;
  const tag = opts.tag || `ball-${Math.round(x)}-${Math.round(y)}`;
  const b = { m: opts.m || 'stone', x, y, w: s, h: s, hang: true, tag };
  const p = piece({ blocks: [b], top: y - s / 2 });
  p.mechanics = [{ type: 'suspended', tag, anchors: [{ x: x + (opts.swing || 0), y: opts.anchorY ?? -30 }], cuttable: opts.cuttable !== false }];
  return p;
}

/**
 * BÚNKER SUBTERRÁNEO: foso bajo el nivel del suelo (mecánica 'pit') con una tapa rompible apoyada en los
 * bordes y los enemigos dentro. Hay que romper la tapa (tiro alto, bomba, perforadora…) o abrirla con un
 * mecanismo. opts: { width=220, depth=90 (≤ 95 para que se vea entero), lidM='stone', lidH=T, lid=true,
 * overlap=30 (apoyo de la tapa a cada lado), enemies:[tipos], tag (de la tapa) }
 */
export function pitBunker(x, opts = {}) {
  const p = piece();
  const width = opts.width || 220;
  const depth = opts.depth || 90;
  const lidH = opts.lidH || T;
  p.mechanics = [{ type: 'pit', x, w: width, depth }];
  if (opts.lid !== false) {
    const lid = beam(opts.lidM || 'stone', x, G, width + 2 * (opts.overlap ?? 30), lidH);
    if (opts.tag) lid.tag = opts.tag;
    p.blocks.push(lid);
    p.top = G - lidH;
  }
  const list = opts.enemies || [];
  list.forEach((type, i) => {
    const ex = x + (i - (list.length - 1) / 2) * Math.min(80, (width - 76) / Math.max(1, list.length - 1 || 1));
    p.enemies.push(foe(type, ex, G + depth));
  });
  if (!list.length) p.slots.push({ x, base: G + depth });
  p.slots.push({ x, base: p.top });
  return p;
}

/** VARIAS PLATAFORMAS estáticas: platforms([[x, y, w], [x, y, w, {m, tag}]…], opts comunes) */
export function platforms(list, opts = {}) {
  const p = piece();
  for (const [x, y, w, o] of list) {
    const q = platform(x, y, w ?? 200, { ...opts, ...(o || {}) });
    p.blocks.push(...q.blocks);
    p.slots.push(...q.slots);
    p.top = Math.min(p.top, q.top);
  }
  return p;
}

/**
 * OBSTÁCULO MÓVIL: bloque cinemático indestructible que va y viene (dx, dy = recorrido total; period en
 * ms; phase en ms para desfasar varios). opts: { w=44, h=160, m='stone', dx=0, dy=-220, period=3600, phase, tag }
 */
export function movingObstacle(x, y, opts = {}) {
  const b = { m: opts.m || 'stone', x, y, w: opts.w || 44, h: opts.h || 160, static: true, invulnerable: opts.invulnerable !== false, move: { type: 'linear', dx: opts.dx ?? 0, dy: opts.dy ?? -220, period: opts.period ?? 3600, phase: opts.phase || 0 } };
  if (opts.tag) b.tag = opts.tag;
  return piece({ blocks: [b], top: y - b.h / 2 });
}

/**
 * TORRE MUY ALTA y estable (precisión): base de piedra ancha y pisos de madera que se estrechan.
 * opts: { span=150 (ancho de la base), h=92, taper=8, stoneFloors=2, mats, enemies:[por piso], roof, tag }
 * Probada hasta 7 pisos (≈ 800 px): no se mueve sola.
 */
export function tallTower(m, x, floors = 5, opts = {}) {
  const stone = opts.stoneFloors ?? 2;
  const mats = opts.mats || [...Array(floors).keys()].map((i) => (i < stone ? 'stone' : m));
  return tower(m, x, floors, { span: 150, h: 92, taper: 8, pw: 24, ...opts, mats });
}

/**
 * CÚPULA DE ESCUDO sobre (x, base) con su generador. Lo de dentro no recibe daño y los pájaros rebotan
 * en la cúpula hasta que el escudo se apaga. opts: { radius=200, base=G,
 *   gen: {x, base} posición del generador (por defecto FUERA, a la izquierda: se rompe con un pájaro),
 *   inside: true → generador DENTRO (inalcanzable): se apaga con `correct` aciertos (3) o `streak`;
 *   external: true → solo lo apaga un mecanismo (acción disableShield),
 *   hp=60, correct, streak, targets, id }
 */
export function shieldDome(x, opts = {}) {
  const base = opts.base ?? G;
  const radius = opts.radius || 200;
  const gen = opts.inside ? { x, base } : { x: x - radius - 70, base, ...(opts.gen || {}) };
  const m = { type: 'shieldGenerator', x: gen.x, base: gen.base ?? base, radius, dome: { x, y: base, radius }, hp: opts.hp ?? 60 };
  for (const k of ['correct', 'streak', 'external', 'targets', 'id', 'tag', 'solid', 'hint']) if (opts[k] != null) m[k] = opts[k];
  const p = piece({ top: base - radius });
  p.mechanics = [m];
  p.generator = { x: gen.x, base: gen.base ?? base };
  return p;
}

/**
 * NÚCLEOS: cores(a.core, b.core, {x, y}…, opts?) → pieza con UNA mecánica 'cores' (un solo contador en
 * el HUD). Los puntos salen de coreCell(...).core o se escriben a mano. El último argumento puede ser
 * opciones: { hp=40, required, blast=120, powers:'tag', defeatAll }
 */
export function cores(...args) {
  const last = args[args.length - 1];
  const opts = last && last.x == null && !Array.isArray(last) ? args.pop() : {};
  const list = args.flat().map((c) => ({ x: c.x, y: c.y, ...(c.hp ? { hp: c.hp } : {}) }));
  const p = piece();
  p.mechanics = [{ type: 'cores', cores: list, ...opts }];
  return p;
}

/** TRAMPA DE GUANTE (trap_glove) apoyada en `base`. opts: { dir=-60 (grados; -90 = arriba), power=17, radius=90, rearm, size=84 } */
export function gloveTrap(x, base = G, opts = {}) {
  const size = opts.size || 84;
  const p = piece({ top: base - size });
  p.mechanics = [{ type: 'trap', kind: 'glove', x, y: base - size / 2, size, dir: opts.dir ?? -60, power: opts.power ?? 17, radius: opts.radius ?? 90, ...(opts.rearm ? { rearm: opts.rearm } : {}), ...(opts.trigger ? { trigger: opts.trigger } : {}), ...(opts.id ? { id: opts.id } : {}) }];
  return p;
}

/**
 * ROCAS QUE CAEN: bloques sujetos en el aire (estáticos) que una placa de presión, un turno o un
 * mecanismo sueltan. boulderTrap(x, y, opts): { n=1, s=64, gap=8, m='stone', hp=420 (aguantan la caída), tag, plate:{x, y} (botón rojo
 * que pulsa un pájaro; por defecto en el suelo debajo), trigger:'touch'|'turn:n'|'structure:tag'|'manual', id }
 */
export function boulderTrap(x, y, opts = {}) {
  const n = opts.n || 1;
  const s = opts.s || 64;
  const gap = opts.gap ?? 8;
  const tag = opts.tag || `rocas-${Math.round(x)}-${Math.round(y)}`;
  const p = piece({ top: y - s / 2 });
  for (let i = 0; i < n; i++) p.blocks.push({ m: opts.m || 'stone', x: x + (i - (n - 1) / 2) * (s + gap), y, w: s, h: s, hp: opts.hp ?? 420, static: true, hold: true, tag });
  const trigger = opts.trigger || 'touch';
  const m = { type: 'trap', kind: 'drop', targetTag: tag, trigger };
  if (trigger === 'touch') Object.assign(m, { x: (opts.plate && opts.plate.x) ?? x, y: (opts.plate && opts.plate.y) ?? G - 12 });
  if (opts.id) m.id = opts.id;
  p.mechanics = [m];
  return p;
}

/**
 * TNT OCULTO: caja que parece de `disguise` (madera…) pero explota al romperse; una chispa en la esquina
 * la delata. hiddenTnt(x, base, { disguise='wood', s=44, tag='tnt-oculto' })
 */
export function hiddenTnt(x, base = G, opts = {}) {
  const s = opts.s || 44;
  const tag = opts.tag || 'tnt-oculto';
  const b = { ...box('tnt', x, base, s), texture: `block_${opts.disguise || 'wood'}_sq`, tag };
  const p = piece({ blocks: [b], top: base - s });
  p.mechanics = [{ type: 'trap', kind: 'hiddenTnt', tag }];
  p.slots.push({ x, base: p.top });
  return p;
}

/**
 * COMPUERTA: losa estática que tapa un paso y que un mecanismo abre (sube y desaparece).
 * gate(m, x, base, h, { w=T, tag, trigger:'correct:2' (si se da, añade el mecanismo), lever:{x, y}, id })
 */
export function gate(m, x, base, h, opts = {}) {
  const tag = opts.tag || `puerta-${Math.round(x)}`;
  const b = { ...post(m, x, base, h, opts.w || T), static: true, invulnerable: true, tag };
  const p = piece({ blocks: [b], top: base - h });
  if (opts.trigger) p.mechanisms = [{ id: opts.id || tag, trigger: opts.trigger, action: 'openGate', targetTag: tag, ...(opts.lever ? { lever: opts.lever } : {}) }];
  return p;
}

/**
 * PUENTE LEVADIZO: tablón estático de pie (hace de muro) que un mecanismo tumba girándolo sobre su
 * bisagra inferior: abre el paso y queda como rampa. drawbridge(m, x, base, len, { w=T, tag, side:'right'|
 * 'left' (hacia dónde cae), trigger, lever, id })
 */
export function drawbridge(m, x, base, len = 180, opts = {}) {
  const tag = opts.tag || `levadizo-${Math.round(x)}`;
  const b = { ...post(m, x, base, len, opts.w || T), static: true, invulnerable: true, tag };
  const p = piece({ blocks: [b], top: base - len });
  if (opts.trigger) p.mechanisms = [{ id: opts.id || tag, trigger: opts.trigger, action: 'lowerBridge', targetTag: tag, hinge: opts.side === 'left' ? 'bottom-left' : 'bottom-right', ...(opts.lever ? { lever: opts.lever } : {}) }];
  return p;
}

/** PLATAFORMA GIRATORIA como pieza: rotor(x, y, { w=260, speed=0.6, m, tag, start, phase }) */
export function rotor(x, y, opts = {}) {
  const p = piece({ top: y - (opts.w || 260) / 2 });
  p.mechanics = [{ type: 'rotatingPlatform', x, y, ...opts }];
  return p;
}

/** ZONA DE GRAVEDAD como pieza: gravityField(x, y, w, h, factor) (factor 0.35 = flota; < 0 = sube; > 1 = pesa) */
export function gravityField(x, y, w = 260, h = 420, factor = 0.35, opts = {}) {
  const p = piece({ top: y - h / 2 });
  p.mechanics = [{ type: 'gravityZone', x, y, w, h, factor, ...opts }];
  return p;
}

/** TERRENO QUE SE DERRUMBA entre from y to: collapsing(from, to, { segments=4, everyTurns=1, startTurn=1, depth=70, order, trigger }) */
export function collapsing(from, to, opts = {}) {
  const p = piece();
  p.mechanics = [{ type: 'collapsingGround', from, to, ...opts }];
  return p;
}

/** ENLACE PROTECTOR: protectorLink({ guardType | guardTag, radius=260, reduce=0.5 }) (sin guardián = se protegen todos entre sí) */
export function protectorLink(opts = {}) {
  const p = piece();
  p.mechanics = [{ type: 'protector', ...opts }];
  return p;
}

/**
 * PUERTA SECRETA (camino alternativo): muro débil con tag que esconde una entrada (ExplorationSystem).
 * secretDoor(m, x, { id, name, tag, cols=1, rows=3, s=44, base, texture }) → + entrances y structures
 */
export function secretDoor(m, x, opts = {}) {
  const tag = opts.tag || `puerta-secreta-${Math.round(x)}`;
  const p = wall(m, x, opts.cols || 1, opts.rows || 3, { s: opts.s, base: opts.base, tag });
  const base = opts.base ?? G;
  p.entrances = [{ id: opts.id || 'pasadizo', pos: { x: x + (opts.dx ?? 0), y: base - 60 }, hiddenBehind: tag, name: opts.name || 'Pasadizo secreto', ...(opts.texture ? { texture: opts.texture } : {}) }];
  p.structures = [{ tag, name: opts.structureName || 'Muro sospechoso' }];
  return p;
}

/** FASE de level.phases a partir de piezas: phase('La muralla', a, b, { birds:['red'], focusX }) */
export function phase(name, ...pieces) {
  const last = pieces[pieces.length - 1];
  const opts = last && !last.blocks && !Array.isArray(last) && !last.mechanics ? pieces.pop() : {};
  const m = merge(...pieces);
  return { name, blocks: m.blocks, enemies: m.enemies, ...(m.mechanics.length ? { mechanics: m.mechanics } : {}), ...opts };
}

/**
 * PUENTE entre x1 y x2 a la altura `base` (cara INFERIOR del tablero = cima de lo que lo sostiene):
 * tablones apoyados en los extremos y en pilares cada `step` px. opts: { step=150, pillars=true,
 * pillarM, h=T }. Los pilares llegan hasta el suelo (opts.ground ?? G).
 */
export function bridge(m, x1, x2, base, opts = {}) {
  const p = piece();
  const a = Math.min(x1, x2);
  const b = Math.max(x1, x2);
  const step = opts.step || 150;
  const n = Math.max(1, Math.round((b - a) / step));
  const seg = (b - a) / n;
  const ground = opts.ground ?? G;
  for (let i = 0; i < n; i++) p.blocks.push(beam(m, a + (i + 0.5) * seg, base, seg, opts.h || T));
  if (opts.pillars !== false) for (let i = 1; i < n; i++) p.blocks.push(post(opts.pillarM || m, a + i * seg, ground, ground - base));
  p.top = base - (opts.h || T);
  for (let i = 0; i < n; i++) p.slots.push({ x: a + (i + 0.5) * seg, base: p.top });
  return tagAll(p, opts.tag);
}

/** PIRÁMIDE de cajas con un enemigo sentado en la cima. opts: { rows=3, s=44, top: tipo de enemigo, tag } */
export function pyramidFort(m, x, opts = {}) {
  const py = pyramid(m, x, opts.base ?? G, opts.rows || 3, opts.s || 44);
  const p = piece({ blocks: py.blocks, top: py.top });
  if (opts.top) p.enemies.push(foe(opts.top, x, py.top));
  else p.slots.push({ x, base: py.top });
  return tagAll(p, opts.tag);
}

/** MURO de cajas: cols × rows. opts: { s=44, tag } (parapeto, escudo, estructura secundaria) */
export function wall(m, x, cols = 1, rows = 3, opts = {}) {
  const s = opts.s || 44;
  const base = opts.base ?? G;
  const p = piece();
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) p.blocks.push(box(m, x + (c - (cols - 1) / 2) * s, base - r * s, s));
  p.top = base - rows * s;
  p.slots.push({ x, base: p.top });
  return tagAll(p, opts.tag);
}

/** CABAÑA: marco con tejado a dos aguas (dos tablones inclinados) y un enemigo dentro */
export function hut(m, x, opts = {}) {
  const span = opts.span || 150;
  const h = opts.h || 100;
  const f = frame(m, x, opts.base ?? G, span, h);
  const p = piece({ blocks: f.blocks, top: f.top });
  if (opts.enemy) p.enemies.push(foe(opts.enemy, x, opts.base ?? G));
  else p.slots.push({ x, base: opts.base ?? G });
  p.blocks.push(box(opts.roofM || m, x, f.top, opts.cap || 40));
  p.top = f.top - (opts.cap || 40);
  return tagAll(p, opts.tag);
}

/**
 * CELDA DE NÚCLEO (fortaleza con varios núcleos): marco con el hueco protegido donde la mecánica 'cores'
 * coloca un núcleo. Devuelve además core:{x, y}: pásalas todas a cores(a.core, b.core…) (un solo contador).
 */
export function coreCell(m, x, opts = {}) {
  const base = opts.base ?? G;
  const f = frame(m, x, base, opts.span || 120, opts.h || 90);
  const p = piece({ blocks: f.blocks, top: f.top });
  p.core = { x, y: base - (opts.lift ?? 14) - 31 };
  p.slots.push({ x, base: f.top });
  return tagAll(p, opts.tag);
}

export default {
  tower, fortress, bunker, platform, hangingPlatform, bridge, pyramidFort, wall, hut, coreCell, merge, tagAll, withTag, shift, mirror,
  tallTower, wreckingBall, pitBunker, platforms, movingObstacle, shieldDome, cores, gloveTrap, boulderTrap, hiddenTnt, gate, drawbridge,
  rotor, gravityField, collapsing, protectorLink, secretDoor, phase,
};
