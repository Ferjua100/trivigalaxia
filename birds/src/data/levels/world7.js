// Mundo 7 — El Reino de las Sombras. Tablas del 6 al 9.
// Fantasía oscura PARA NIÑOS: bosque encantado, castillo abandonado, cementerio mágico (bonito, con
// flores que brillan), pueblo fantasma, torre de los fantasmas y palacio de las sombras. 14 niveles.
//
// REDISEÑO 3.0 (agente levels-78). Se conservan ids, nombres, tipo (kind), tablas, tipo de objetivo, jefes
// y las mecánicas propias del mundo (oscuridad con linterna, enemigos invisibles, cristal de sombra que
// desaparece, bloques encantados, portales, columna de gravedad invertida). Cada nivel tiene ahora una
// CONFIGURACIÓN distinta de la del anterior:
//   7-1  casa del árbol (zonas separadas, sencillo)        7-2  jaulas COLGADAS + murciélago ladrón
//   7-3  TORRE ALTÍSIMA encantada + fantasma duplicador     7-4  PLATAFORMAS con puentes que desaparecen + caballero de hierro
//   7-5  JEFE Señor de las Sombras (lámpara colgada)        7-6  criptas SUBTERRÁNEAS + terremoto (evento)
//   7-7  ESPECIAL oscuridad + portón que abre un ACIERTO    7-8  FORTALEZA VERTICAL + columna de gravedad + dragoncito
//   7-9  ESPECIAL cámara de portales + cofre con secuencia  7-10 TRAMPAS del brujo (rocas con botón, caldero) + mago dimensional
//   7-11 guardia que SE PROTEGE (enlace protector)          7-12 DESAFÍO invisibles en plataforma colgada
//   7-13 TRES FASES (puertas, patio, antesala)              7-14 JEFE FINAL Rey de las Sombras
// Enemigos 3.0 presentados de uno en uno: murciélago ladrón (7-2), fantasma duplicador (7-3), caballero de
// hierro (7-4), dragón pequeño (7-8), mago dimensional (7-10). Después se combinan (7-11, 7-13).
// Escenarios (level.scenery): w7_forest · shadow · w7_castle · w7_graveyard · ghosttown · w7_tower ·
// w7_palace (nunca más de 2 seguidos iguales; se usan los 7).
// Secretos que se descubren desde aquí (data/levels/secret/world7.js):
//   7-S1 (oculto)        la entrada escondida tras el montón de huesos de 7-6
//   7-S2 (tesoro)        hacer estallar el caldero del brujo de 7-10 (estructura secundaria)
//   7-S3 (supervivencia) superar 7-7 y 7-9 sin ningún fallo matemático (o una racha de 7 aciertos)
// El objeto secreto 2.0 de 7-3 (Joya de la X) sigue igual (posición automática alcanzable).
// Todo se coloca con las ayudas de helpers.js / prefabs.js (y exacta desde la superficie de apoyo).
// Mecánicas: systems/mechanics/world7.js + v3.js · Enemigos: data/enemies/world7.js, v3a.js, v3b.js.

import { G, post, beam, box, foe, frame, stack, seat } from './helpers.js';
import { build, finish } from './world4.js';
import { tower, fortress, tallTower, platform, hangingPlatform, wreckingBall, pitBunker, boulderTrap, hiddenTnt, gate, protectorLink, secretDoor, phase, merge } from './prefabs.js';
import { ENEMIES } from '../enemies.js';
import { MATERIALS } from '../../physics/Materials.js';

const FOCUS = [6, 7, 8, 9];

/**
 * Umbrales de estrellas 3.0 (mundos 7 y 8): cuentan los enemigos y bloques de TODAS las fases y solo los
 * bloques que se pueden romper. 3 estrellas = todos los enemigos + un tercio de los bloques + `spare`
 * pájaros sin usar (por defecto, un tercio). Los enemigos que pueden huir (ladrón) no cuentan.
 */
export function fin(level, o = {}) {
  if (level.starThresholds) return level;
  const ph = level.phases || [];
  const en = [...level.enemies, ...ph.flatMap((p) => p.enemies || [])].filter((e) => e.type !== 'thiefbat');
  const bl = [...level.blocks, ...ph.flatMap((p) => p.blocks || [])].filter((b) => !b.invulnerable && !b.static && !b.hold);
  const E = en.reduce((s, e) => s + (ENEMIES[e.type] || ENEMIES.basic).points, 0) + (o.extra || 0);
  const B = bl.reduce((s, b) => s + (MATERIALS[b.m] ? MATERIALS[b.m].points : 500), 0);
  const nb = level.birds.length + ph.reduce((s, p) => s + (p.birds || []).length, 0);
  const spare = o.spare ?? Math.max(1, Math.round(nb / 3));
  const r = (v) => Math.round(v / 500) * 500;
  const s1 = r(E * 0.6);
  const s2 = Math.max(r(E + B * 0.15 + 10000), s1 + 5000);
  const s3 = Math.max(r(E + B * (o.bf ?? 0.3) + spare * 10000), s2 + 8000);
  level.starThresholds = [s1, s2, s3];
  return level;
}

/** Nivel = campos propios + piezas de prefabs.js (une bloques, enemigos, mecánicas, objetos, mecanismos…) */
export function compose(level, ...pieces) {
  const m = merge(...pieces);
  const out = { ...level };
  for (const k of ['blocks', 'enemies', 'mechanics', 'pickups', 'mechanisms', 'entrances', 'structures']) {
    const own = level[k] || [];
    const all = k === 'mechanics' ? [...own, ...m[k]] : [...m[k], ...own];
    if (all.length || k === 'blocks' || k === 'enemies') out[k] = all;
  }
  return out;
}
const tagged = (list, tag) => build(list).map((b) => ({ ...b, tag }));

/** Ambiente del mundo (niebla lila, decorado y luciérnagas) según el escenario */
const amb = (theme) => ({ type: 'shadowAmbience', theme });
/** Plataforma de cristal de sombra que desaparece y aparece (estática e indestructible) */
const vanish = (x, y, w, h, phase = 0) => ({ m: 'stone', x, y, w, h, static: true, invulnerable: true, tag: 'w7_vanish', texture: 'fx_w7_platform', phase });
/** Bloque encantado que levita (cinemático): con un buen golpe se rompe el hechizo y cae pesado */
const floater = (x, y, w, h, dy = -16, period = 2600) => ({ m: 'stone', x, y, w, h, tag: 'w7_enchanted', move: { type: 'linear', dy, period } });
/** Marca bloques como encantados (más resistentes, brillan y se rompen con chispas mágicas) */
const enchant = (part) => {
  const list = Array.isArray(part) ? part : part.blocks || [part];
  list.forEach((b) => (b.tag = 'w7_enchanted'));
  return part;
};
/** Muro indestructible (puzle de portales) */
const wall = (x, y, w, h) => ({ m: 'metal', x, y, w, h, static: true, invulnerable: true });
/** Valla decorativa de hueso (bloque de madera con textura de hueso) */
const bonePost = (x, base, h) => ({ ...post('wood', x, base, h), texture: 'fx_w7_bone' });

/** Ambiente sin el decorado 2.0 (los escenarios nuevos ya traen el suyo) */
const ambLite = (theme) => ({ type: 'shadowAmbience', theme, props: false });

// ---------------------------------------------------------------------------
// 7-1: El bosque encantado. Bienvenida suave con ZONAS SEPARADAS: la cabaña, el nido del árbol (sobre una
// rama que no se rompe) y la caseta del fondo. Primer murciélago.
// ---------------------------------------------------------------------------
const l1 = (() => {
  const a = frame('wood', 1380, G, 140, 100);
  const rama = platform(1720, 600, 230, { m: 'wood' });
  const nido = seat('basic', 1720, rama.top, 'wood', 40, 14);
  const c = frame('wood', 2060, G, 140, 100);
  return fin(
    compose(
      {
        id: '7-1',
        name: 'El bosque encantado',
        kind: 'normal',
        archetype: 'nido-en-la-rama',
        scenery: 'w7_forest',
        birds: ['red', 'yellow', 'blue', 'red', 'red', 'blue'], // QA 3.0: un pájaro más para abrir mundo
        tables: [6],
        objective: { type: 'enemies', text: '¡Bienvenido al Reino de las Sombras! Derriba a los gremlins (uno está en la rama del árbol) y al murciélago.' },
        boss: false,
        mechanics: [amb('forest')],
        blocks: build(a, box('glass', 1380, a.top, 44), nido, c, box('wood', 2060, c.top, 44)),
        starThresholds: [11000, 26000, 35000],
        enemies: [foe('basic', 1380, G), nido.enemy, foe('basic', 2060, G), { type: 'bat', x: 1900, y: 440 }],
        pickups: [{ id: '7-1:gema', type: 'gem', variant: 'blue', pos: { x: 1550, y: 470 }, name: 'Zafiro del bosque', hint: 'Flota entre la cabaña y la casa del árbol del bosque encantado (7-1).' }],
      },
      rama,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-2: Murciélagos en la niebla. ESTRUCTURAS SUSPENDIDAS: dos jaulas cuelgan de cuerdas (córtalas y cae
// todo). Se presenta el MURCIÉLAGO LADRÓN: si no lo derribas a tiempo, se lleva la llave.
// ---------------------------------------------------------------------------
const l2 = (() => {
  const j1 = hangingPlatform(1420, 560, 210, { enemies: ['basic', 'basic'], tag: 'jaula-grande' });
  const j2 = hangingPlatform(1790, 450, 190, { enemies: ['bucket'], tag: 'jaula-alta', splay: 30 });
  const c1 = frame('stone', 2080, G, 150, 110);
  return fin(
    compose(
      {
        id: '7-2',
        name: 'Murciélagos en la niebla',
        kind: 'normal',
        archetype: 'jaulas-colgadas',
        scenery: 'shadow',
        birds: ['blue', 'red', 'blue', 'yellow', 'red', 'red'],
        tables: [7],
        objective: { type: 'enemies', text: 'Las jaulas cuelgan de cuerdas: ¡córtalas con tu pájaro! Y derriba al murciélago ladrón antes de que se lleve la llave.' },
        boss: false,
        mechanics: [ambLite('forest')],
        blocks: build(c1),
        enemies: [
          foe('helmet', 2080, G),
          foe('basic', 2080, c1.top),
          { type: 'bat', x: 1240, y: 400, behavior: { id: 'swoop', phase: 0 } },
          { type: 'bat', x: 1290, y: 400, behavior: { id: 'swoop', phase: Math.PI } },
          { type: 'thiefbat', x: 1610, y: 300 },
        ],
        pickups: [{ id: '7-2:llave', type: 'key', pos: { x: 1610, y: 660 }, name: 'Llave de la niebla', hint: 'Brilla en el suelo entre las dos jaulas colgadas de 7-2. ¡Cógela antes que el murciélago ladrón!' }],
      },
      j1,
      j2,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-3: Fantasmas entre los árboles. TORRE MUY ALTA de precisión (el árbol hueco, cinco pisos) con un bloque
// encantado que levita al lado. Se presenta el FANTASMA DUPLICADOR: solo el de verdad suelta chispitas.
// ---------------------------------------------------------------------------
const l3 = (() => {
  const tw = tallTower('wood', 1760, 5, { enemies: ['basic', null, 'bucket', null, 'basic'] });
  const hut = enchant(frame('stone', 2080, G, 140, 110));
  return fin(
    compose(
      {
        id: '7-3',
        name: 'Fantasmas entre los árboles',
        kind: 'normal',
        archetype: 'árbol-hueco-altísimo',
        scenery: 'w7_forest',
        birds: ['ice', 'red', 'yellow', 'red', 'blue', 'red'],
        tables: [8],
        objective: { type: 'enemies', text: 'El árbol hueco es altísimo: ¡apunta bien! El fantasma duplicador hace copias: el de verdad suelta chispitas.' },
        boss: false,
        mechanics: [amb('forest'), { type: 'enchantedBlock' }],
        blocks: build(hut, floater(2080, 500, 130, 30)),
        enemies: [foe('basic', 2080, G), { type: 'ghost', x: 1580, y: 380 }, { type: 'dupghost', x: 1400, y: 600 }],
      },
      tw,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-4: El puente que desaparece. VARIAS PLATAFORMAS de piedra unidas por puentes de cristal de sombra que
// van y vienen. Se presenta el CABALLERO DE HIERRO: su escudo para los golpes de frente: hay que darle
// desde arriba, cuando el puente alto de cristal no está. En el 2.º turno pasa corriendo el gremlin dorado.
// ---------------------------------------------------------------------------
const l4 = (() => {
  const p1 = platform(1420, 650, 200);
  const p2 = platform(1790, 520, 220);
  const p3 = platform(2110, 640, 190);
  const h1 = seat('basic', 1420, p1.top, 'wood', 40, 14);
  const h2 = seat('bucket', 1790, p2.top, 'stone', 40, 14);
  const h3 = seat('basic', 2110, p3.top, 'glass', 40, 14);
  return fin(
    compose(
      {
        id: '7-4',
        name: 'El puente que desaparece',
        kind: 'normal',
        archetype: 'plataformas-con-puentes-fantasma',
        scenery: 'w7_castle',
        birds: ['ninja', 'red', 'electric', 'yellow', 'red', 'red'],
        tables: [6, 7],
        objective: { type: 'enemies', text: 'Los puentes de cristal desaparecen y vuelven. ¡Dispara cuando no estén! Al caballero de hierro, dale desde arriba.' },
        boss: false,
        mechanics: [amb('castle'), { type: 'vanishingPlatform', on: 3400, off: 2600 }],
        blocks: build(h1, h2, h3, box('wood', 1350, p1.top, 40), box('tnt', 1860, p2.top, 40), vanish(1250, G - 120, 28, 240, 0), vanish(1605, 590, 150, 24, 2000), vanish(1950, 470, 120, 24, 1000)),
        enemies: [
          h1.enemy,
          h2.enemy,
          h3.enemy,
          foe('basic', 1605, G),
          { ...foe('ironknight', 1950, G), behavior: { id: 'frontShield', front: 'left' } },
        ],
        encounters: [{ id: 'golden', when: { turn: 2 } }],
        pickups: [{ id: '7-4:estrella', type: 'goldStar', pos: { x: 1790, y: 300 }, name: 'Estrella del torreón', hint: 'Muy alta, justo encima de la plataforma del medio de El puente que desaparece (7-4).' }],
      },
      p1,
      p2,
      p3,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-5: JEFE INTERMEDIO — El Señor de las Sombras (copias oscuras; el de verdad brilla en dorado).
// Arena 3.0: una lámpara de piedra cuelga sobre la caseta de madera (corta la cuerda y cae).
// ---------------------------------------------------------------------------
const l5 = (() => {
  const f1 = frame('stone', 1450, G, 150, 110, { pw: 24 });
  const f2 = frame('wood', 1700, G, 140, 120);
  const f3 = frame('stone', 2100, G, 160, 140, { pw: 26 });
  const lamp = wreckingBall(1700, 330, { s: 60, tag: 'lampara-del-castillo' });
  return finish(
    compose(
      {
        id: '7-5',
        name: 'El Señor de las Sombras',
        kind: 'boss',
        archetype: 'jefe-señor-de-las-sombras',
        scenery: 'w7_castle',
        birds: ['red', 'yellow', 'blue', 'black', 'electric', 'red', 'ninja'],
        tables: [6, 7, 8],
        objective: { type: 'enemies', text: '¡Jefe intermedio! El Señor de las Sombras hace copias: el de verdad brilla en dorado.' },
        boss: true,
        starThresholds: [26500, 56000, 70000],
        mechanics: [amb('castle')],
        blocks: build(f1, f2, f3, box('wood', 1450, f1.top, 44), box('glass', 1700, f2.top, 40), box('tnt', 1900, G, 48), post('stone', 1280, G, 100, 30)),
        enemies: [
          { type: 'boss', bossType: 'shadowLord', x: 1900, y: 520, questionsToDefeat: 5, bossName: 'SEÑOR DE LAS SOMBRAS' },
          foe('basic', 1450, G),
          foe('skeleton', 1700, G),
          foe('bucket', 2100, f3.top),
        ],
        pickups: [{ id: '7-5:reliquia', type: 'relic', pos: { x: 1280, y: 640 }, name: 'Farol del Señor de las Sombras', hint: 'Está sobre el pilar de piedra de la entrada, en el nivel del Señor de las Sombras (7-5).' }],
      },
      lamp,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-6: El cementerio mágico. FORTALEZAS SUBTERRÁNEAS: dos criptas bajo el suelo (una con tapa de madera y
// otra de piedra con un mausoleo encima). Tras el 2.º disparo, un temblor agrieta todos los bloques.
// El montón de huesos del fondo esconde la entrada a la biblioteca prohibida (7-S1).
// ---------------------------------------------------------------------------
const l6 = (() => {
  const c1 = pitBunker(1470, { width: 230, depth: 92, enemies: ['skeleton', 'basic'], lidM: 'wood', tag: 'losa-de-madera' });
  const c2 = pitBunker(1890, { width: 200, depth: 92, enemies: ['bucket'], lidM: 'stone', tag: 'losa-de-piedra' });
  const mau = tower('stone', 1890, 1, { base: c2.top, span: 140, h: 96, enemies: ['basic'] });
  const bones = secretDoor('wood', 2190, { id: 'cripta', rows: 2, s: 48, tag: 'monton-de-huesos', name: 'La cripta olvidada', structureName: 'El montón de huesos' });
  bones.blocks.forEach((b) => (b.texture = 'fx_w7_bone'));
  return fin(
    compose(
      {
        id: '7-6',
        name: 'El cementerio mágico',
        kind: 'normal',
        archetype: 'criptas-subterráneas',
        scenery: 'w7_graveyard',
        birds: ['black', 'gravity', 'red', 'yellow', 'red', 'black'],
        tables: [8, 9],
        objective: { type: 'enemies', text: 'Los gremlins se esconden en criptas bajo el suelo: ¡rompe las tapas! Los esqueletos levantan vallas de hueso.' },
        boss: false,
        mechanics: [amb('graveyard')],
        blocks: build(box('tnt', 1996, c2.top, 44), bonePost(1250, G, 70)),
        enemies: [foe('skeleton', 1690, G), { type: 'ghost', x: 1690, y: 470 }],
        events: [{ type: 'quake', when: { afterShots: 2 } }],
      },
      c1,
      c2,
      mau,
      bones,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-7: ESPECIAL — Linternas en la noche. Oscuridad total: el pájaro lleva una linterna y cada acierto
// enciende una luz mágica. MECANISMO POR ACIERTO: el 2.º acierto abre el portón del pueblo fantasma.
// El cofre del farolero necesita una llave.
// ---------------------------------------------------------------------------
const l7 = (() => {
  const a = frame('wood', 1330, G, 130, 100);
  const door = gate('stone', 1540, G, 190, { w: 26, tag: 'porton-del-pueblo', trigger: 'correct:2', lever: { x: 1200, y: G - 40 } });
  const fort = fortress('stone', 1830, { cols: 2, floors: 2, cell: 150, h: 105, mats: ['stone', 'wood'], enemies: [['bucket', 'basic'], ['helmet']] });
  return fin(
    compose(
      {
        id: '7-7',
        name: 'Linternas en la noche',
        kind: 'special',
        archetype: 'oscuridad-con-portón',
        scenery: 'ghosttown',
        birds: ['red', 'yellow', 'black', 'red', 'blue', 'red'],
        tables: FOCUS,
        objective: { type: 'enemies', text: '¡Todo está oscuro! Tu pájaro lleva una linterna y cada acierto enciende una luz mágica. El 2.º acierto abre el portón.' },
        boss: false,
        mechanics: [ambLite('graveyard'), { type: 'darkness', alpha: 0.9, radius: 230, revealMs: 4500 }],
        blocks: build(a),
        enemies: [foe('basic', 1330, G), foe('skeleton', 2130, G)],
        pickups: [{ id: '7-7:cofre', type: 'chest', key: true, pos: { x: 2210, y: G - 36 }, reward: { coins: 60, gems: 1 }, name: 'Cofre del farolero', hint: 'Al fondo del pueblo fantasma (7-7), en la oscuridad, hay un cofre con cerradura: necesitas una llave.' }],
      },
      door,
      fort,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-8: La torre de los fantasmas. FORTALEZA VERTICAL de tres pisos y, delante, la columna de luz donde todo
// flota hacia arriba. Se presenta el DRAGÓN PEQUEÑO: su bola de fuego empuja al pájaro y quema la madera.
// La vidriera del fondo esconde un fragmento del Sello del Fénix. En el 3.er turno cae una caja de ayuda.
// ---------------------------------------------------------------------------
const l8 = (() => {
  const Z = { x: 1330, y: 540, w: 170, h: 480 };
  const fort = fortress('stone', 1790, { cols: 3, floors: 3, cell: 116, h: 96, mats: ['wood', 'wood', 'glass'], enemies: [['basic', null, 'bucket'], [null, 'basic'], ['helmet']] });
  return fin(
    compose(
      {
        id: '7-8',
        name: 'La torre de los fantasmas',
        kind: 'normal',
        archetype: 'fortaleza-vertical-con-columna-de-luz',
        scenery: 'w7_tower',
        birds: ['gravity', 'red', 'meteor', 'yellow', 'blue', 'red'],
        tables: [7, 8],
        objective: { type: 'enemies', text: 'En la columna de luz todo flota hacia arriba: ¡úsala para subir tu disparo! El dragoncito lanza fuego y luego descansa un turno.' },
        boss: false,
        mechanics: [amb('tower'), { type: 'invertedGravityZone', ...Z }],
        blocks: [box('tnt', 1790, G, 44), ...tagged(stack('glass', 2222, G, 2, 44), 'vidriera')],
        enemies: [
          // gremlin atrapado en la columna, ya flotando en su línea de flotación
          { type: 'basic', x: Z.x, y: Math.round(Z.y - Z.h / 2 + Z.h * 0.22 + 29) },
          foe('babydragon', 2090, G),
        ],
        structures: [{ tag: 'vidriera', name: 'La vidriera de la torre' }],
        pickups: [{ id: '7-8:fragmento', type: 'fragment', pos: { x: 2222, y: G - 50 }, hiddenBehind: 'vidriera', name: 'Fragmento de la torre', hint: 'Al fondo de la torre de los fantasmas (7-8) hay una vidriera de cristal. Rómpela: guarda un fragmento del Sello.' }],
        events: [{ type: 'supplyDrop', when: { turn: 3 } }],
      },
      fort,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-9: ESPECIAL — Portales de la torre. Los gremlins se esconden en una cámara de metal indestructible:
// ¡entra por el portal y el pájaro saldrá DENTRO! Sobre el techo hay un cofre dorado con candado
// matemático: se abre con 3 aciertos seguidos (COFRE CON SECUENCIA).
// ---------------------------------------------------------------------------
const l9 = (() => {
  const out = frame('wood', 1300, G, 120, 90);
  const inner = frame('wood', 1820, G, 140, 90);
  return fin({
    id: '7-9',
    name: 'Portales de la torre',
    kind: 'special',
    archetype: 'cámara-de-portales',
    scenery: 'w7_tower',
    birds: ['red', 'red', 'yellow', 'red', 'black', 'red', 'blue'],
    tables: FOCUS,
    objective: { type: 'enemies', text: 'La cámara de metal no se rompe. ¡Lanza tu pájaro por el portal y saldrá dentro! Tres aciertos seguidos abren el cofre.' },
    boss: false,
    mechanics: [
      amb('tower'),
      {
        type: 'teleportBlock',
        radius: 46,
        pairs: [
          { a: { x: 980, y: 540 }, b: { x: 1610, y: 610 } },
          { a: { x: 1150, y: 330 }, b: { x: 1980, y: 600 }, color: 0x7df9ff },
        ],
      },
    ],
    blocks: build(
      out,
      // cámara: pared izquierda, techo y pared derecha (estáticos e indestructibles)
      wall(1520, G - 150, 40, 300),
      wall(1800, G - 315, 600, 30),
      wall(2080, G - 150, 40, 300),
      inner,
      box('glass', 1700, G, 40),
      box('tnt', 2000, G, 40),
    ),
    enemies: [foe('basic', 1300, out.top), foe('basic', 1640, G), foe('bucket', 1820, G), foe('basic', 1820, inner.top), foe('basic', 1700, G - 330)],
    pickups: [{ id: '7-9:cofre', type: 'chest', gold: true, pos: { x: 1960, y: G - 366 }, mathLock: { sequence: 3 }, reward: { coins: 70, gems: 2 }, name: 'Cofre de los portales', hint: 'Sobre el techo de la cámara de metal de 7-9 hay un cofre dorado: se abre con 3 aciertos seguidos.' }],
  });
})();

// ---------------------------------------------------------------------------
// 7-10: El brujo de las sombras. ESTRUCTURA CON TRAMPAS: el botón rojo de la columna suelta dos rocas sobre
// la torre del brujo, y su caldero (parece una caja de madera… pero echa chispas) explota. Se presenta el
// MAGO DIMENSIONAL, que abre portales delante de él. Si revientas el caldero, sale un gremlin emboscado.
// ---------------------------------------------------------------------------
const l10 = (() => {
  const col = stack('stone', 1300, G, 3, 50);
  const tw = tower('stone', 1690, 2, { span: 170, h: [120, 95], mats: ['stone', 'wood'], enemies: ['darkknight', 'warlock'] });
  const rocks = boulderTrap(1690, 330, { n: 2, s: 60, plate: { x: 1300, y: col.top - 12 }, tag: 'rocas-del-brujo' });
  const pot = hiddenTnt(1930, G, { disguise: 'wood', tag: 'caldero-del-brujo' });
  return fin(
    compose(
      {
        id: '7-10',
        name: 'El brujo de las sombras',
        kind: 'normal',
        archetype: 'torre-del-brujo-con-trampas',
        scenery: 'ghosttown',
        birds: ['red', 'ninja', 'yellow', 'electric', 'black', 'red'],
        tables: [8, 9],
        objective: { type: 'enemies', text: 'Pulsa el botón rojo de la columna y caerán las rocas sobre el brujo. ¡Su caldero echa chispas! El mago abre portales.' },
        boss: false,
        mechanics: [ambLite('tower')],
        blocks: build(col, box('wood', 1974, G), box('wood', 2018, G), box('wood', 1952, G - 44), box('wood', 1996, G - 44)),
        enemies: [foe('basic', 1480, G), foe('basic', 1974, G - 88), foe('dimmage', 2150, G)],
        structures: [{ tag: 'caldero-del-brujo', name: 'El caldero del brujo' }],
        encounters: [{ id: 'ambusher', when: { structure: 'caldero-del-brujo' } }],
      },
      tw,
      rocks,
      pot,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 7-11: Caballeros del palacio. ENEMIGOS QUE SE PROTEGEN: mientras el caballero oscuro siga en lo alto del
// trono, su guardia recibe mucho menos daño (enlace visible). Columnas encantadas y cristal de sombra.
// En el 2.º turno aparece un cofre sorpresa.
// ---------------------------------------------------------------------------
const l11 = (() => {
  const f1 = frame('stone', 1420, G, 150, 110, { pw: 24 });
  const f2 = enchant(frame('stone', 1750, G, 190, 120, { pw: 26 }));
  const f3 = frame('wood', 2080, G, 150, 100);
  return fin(
    compose(
      {
        id: '7-11',
        name: 'Caballeros del palacio',
        kind: 'normal',
        archetype: 'guardia-que-se-protege',
        scenery: 'w7_palace',
        birds: ['meteor', 'red', 'ninja', 'ice', 'yellow', 'red', 'black'],
        tables: [6, 7, 8, 9],
        objective: { type: 'enemies', text: 'El caballero oscuro del trono protege a toda su guardia. ¡Derríbalo primero, desde arriba!' },
        boss: false,
        mechanics: [amb('palace'), { type: 'vanishingPlatform', on: 3200, off: 2600 }, { type: 'enchantedBlock' }],
        blocks: build(f1, f2, f3, vanish(1250, G - 110, 26, 220, 0), vanish(1585, 600, 110, 24, 1800)),
        enemies: [
          foe('basic', 1420, G),
          { ...foe('ironknight', 1420, f1.top), behavior: { id: 'frontShield', front: 'left' } },
          foe('basic', 1585, G),
          foe('darkknight', 1750, f2.top),
          foe('skeleton', 2080, G),
          foe('basic', 2080, f3.top),
        ],
        events: [{ type: 'surpriseChest', when: { turn: 2 } }],
        pickups: [{ id: '7-11:gema', type: 'gem', variant: 'red', pos: { x: 1585, y: 400 }, name: 'Rubí del palacio', hint: 'Flota entre la primera torre y el trono de Caballeros del palacio (7-11).' }],
      },
      protectorLink({ guardType: 'darkknight', radius: 400, reduce: 0.5 }),
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 7-12: DESAFÍO (opcional) — Sombras invisibles. Los enemigos casi no se ven: solo cerca de tu pájaro y
// unos segundos tras cada acierto. Dos de ellos están en una plataforma COLGADA. ¡Reto: pocos pájaros!
// ---------------------------------------------------------------------------
const l12 = (() => {
  const hang = hangingPlatform(1450, 520, 220, { enemies: ['basic', 'bucket'], tag: 'balcon-colgado' });
  const tw = tower('wood', 1800, 2, { span: 150, h: [100, 90], enemies: ['skeleton', 'basic'] });
  const f3 = frame('wood', 2110, G, 150, 110);
  return fin(
    compose(
      {
        id: '7-12',
        name: 'Desafío: sombras invisibles',
        kind: 'challenge',
        optional: true,
        archetype: 'invisibles-en-el-balcón-colgado',
        scenery: 'shadow',
        birds: ['meteor', 'electric', 'ninja', 'gravity', 'black'],
        tables: FOCUS,
        objective: { type: 'fewBirds', value: 3, text: '¡Desafío! Los enemigos son casi invisibles: cada acierto los ilumina. ¿Puedes con solo 3 pájaros?' },
        boss: false,
        starThresholds: [25000, 45000, 56000],
        mechanics: [ambLite('palace'), { type: 'invisibleEnemy', alpha: 0.14, radius: 240, revealMs: 3600 }],
        blocks: build(f3),
        enemies: [foe('helmet', 2110, G), { type: 'ghost', x: 1640, y: 600 }, { type: 'bat', x: 2000, y: 400, behavior: { id: 'swoop', phase: 0 } }],
        pickups: [{ id: '7-12:mapa', type: 'map', pos: { x: 2110, y: 600 }, name: 'Mapa de las sombras', hint: 'En el desafío de las sombras invisibles (7-12), encima de la caseta del fondo.' }],
      },
      hang,
      tw,
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 7-13: Las puertas del palacio. NIVEL EN TRES FASES: las puertas (caballero oscuro y su guardia), el patio
// (fortaleza del brujo) y la antesala del Rey (torre altísima, mago dimensional y fantasma duplicador).
// Con cada fase llegan pájaros de refuerzo. El portal mágico sigue llevando detrás de las torres.
// ---------------------------------------------------------------------------
const l13 = (() => {
  const gateT = tower('stone', 1450, 2, { span: 140, h: 100, mats: ['stone', 'wood'], enemies: ['basic', null] });
  const hut = frame('wood', 1960, G, 150, 110);
  const patio = fortress('stone', 1680, { cols: 2, floors: 2, cell: 150, h: 105, mats: ['stone', 'wood'], enemies: [['basic', 'helmet'], ['warlock']] });
  const ante = tallTower('wood', 1820, 4, { enemies: ['basic', null, 'bucket', null] });
  return fin(
    compose(
      {
        id: '7-13',
        name: 'Las puertas del palacio',
        kind: 'normal',
        archetype: 'tres-fases-del-palacio',
        scenery: 'w7_palace',
        birds: ['gold', 'meteor', 'electric', 'ninja', 'red', 'yellow'],
        tables: [7, 8, 9],
        objective: { type: 'enemies', text: '¡Tres fases! Las puertas, el patio y la antesala del Rey. Prueba el portal mágico: te lleva detrás de las torres.' },
        boss: false,
        mechanics: [amb('palace'), { type: 'teleportBlock', pairs: [{ a: { x: 1000, y: 450 }, b: { x: 2040, y: 300 } }] }],
        blocks: build(hut),
        enemies: [
          foe('darkknight', 1700, G),
          foe('bucket', 1960, G),
        ],
        phases: [
          phase('El patio del palacio', patio, { birds: ['red', 'yellow', 'black'] }),
          phase('La antesala del Rey', ante, { blocks: [], enemies: [foe('dimmage', 2120, G), { type: 'dupghost', x: 1420, y: 560 }] }, { birds: ['red', 'blue', 'black'] }),
        ],
        pickups: [{ id: '7-13:fragmento', type: 'fragment', pos: { x: 1250, y: 300 }, name: 'Fragmento del palacio', hint: 'Flota muy alto, antes de las puertas del palacio (7-13). Hace falta un tiro alto y corto.' }],
      },
      gateT,
    ),
    { spare: 2 },
  );
})();

// ---------------------------------------------------------------------------
// 7-14: JEFE FINAL — El Rey de las Sombras (anillos mágicos, invisibilidad y sombras ayudantes).
// Arena 3.0: la gran lámpara del salón cuelga sobre la caseta de madera.
// ---------------------------------------------------------------------------
const l14 = (() => {
  const f1 = frame('stone', 1400, G, 150, 110, { pw: 24 });
  const f2 = frame('wood', 1620, G, 120, 100);
  const back = frame('stone', 2180, G, 110, 120, { pw: 24 });
  const lamp = wreckingBall(1620, 340, { s: 60, tag: 'lampara-del-salon' });
  return finish(
    compose(
      {
        id: '7-14',
        name: 'El Rey de las Sombras',
        kind: 'boss',
        archetype: 'jefe-final-rey-de-las-sombras',
        scenery: 'w7_palace',
        birds: ['gold', 'meteor', 'red', 'yellow', 'blue', 'black', 'electric', 'red'],
        tables: FOCUS,
        objective: { type: 'enemies', text: '¡JEFE FINAL! Cada acierto lanza un golpe mágico al Rey de las Sombras. ¡Libera el reino!' },
        boss: true,
        starThresholds: [25000, 54000, 67500],
        mechanics: [amb('palace')],
        blocks: build(f1, f2, back, box('tnt', 1400, f1.top, 44), box('glass', 1620, f2.top, 40), box('tnt', 1780, G, 48)),
        enemies: [
          { type: 'boss', bossType: 'shadowKing', x: 1960, y: G - 105, questionsToDefeat: 6, bossName: 'REY DE LAS SOMBRAS' },
          foe('basic', 1400, G),
          foe('helmet', 1620, G),
          foe('basic', 2180, G),
        ],
        pickups: [{ id: '7-14:estrella', type: 'goldStar', pos: { x: 1400, y: 470 }, name: 'Estrella del Rey', hint: 'Flota sobre la primera torre del salón del Rey de las Sombras (7-14).' }],
      },
      lamp,
    ),
  );
})();

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12, l13, l14];
