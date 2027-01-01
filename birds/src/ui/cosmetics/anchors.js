// Tabla de ANCLAJES por pájaro para sombreros y accesorios (dueño: agente cosmetics).
// Unidades: radio del pájaro (r). Origen (0,0) = centro del cuerpo (Bird.fitSprite coloca ahí sprite.x/y).
// x positivo = hacia delante (los pájaros miran a la derecha), y positivo = hacia abajo.
//   head:  punto donde se APOYA el sombrero (parte alta de la cabeza), con su inclinación (rad)
//   hat:   escala del sombrero respecto a la base (cabezas pequeñas → menor)
//   eyes:  centro entre los dos ojos y separación entre ellos (gafas, monóculo, antifaz ninja)
//   eyeR:  radio aproximado de cada ojo
//   neck:  cuello (bufanda, collar)
//   back:  espalda (mochila, alas, capa, propulsor)
// Medido sobre el arte de Higgsfield (assets/generated/bird_*.png) con la misma escala que Bird.fitSprite.
// Pájaros desconocidos → DEFAULT_ANCHOR.

import { skin4Anchor } from './skins4.js';

export const DEFAULT_ANCHOR = {
  head: { x: 0.12, y: -0.86, rot: 0.08 },
  hat: 1,
  eyes: { x: 0.46, y: -0.1, gap: 0.52 },
  eyeR: 0.22,
  neck: { x: 0.18, y: 0.5 },
  back: { x: -0.8, y: 0.08 },
  body: 1,
};

export const BIRD_ANCHORS = {
  red: { head: { x: 0.14, y: -0.9, rot: 0.06 }, eyes: { x: 0.47, y: -0.12, gap: 0.54 }, neck: { x: 0.2, y: 0.48 }, back: { x: -0.85, y: 0.05 } },
  yellow: { head: { x: 0.42, y: -0.5, rot: 0.12 }, hat: 0.82, eyes: { x: 0.67, y: 0.18, gap: 0.37 }, eyeR: 0.18, neck: { x: 0.45, y: 0.66 }, back: { x: -0.3, y: 0.45 }, body: 0.85 },
  blue: { head: { x: 0.12, y: -0.86, rot: 0.06 }, eyes: { x: 0.55, y: 0.0, gap: 0.43 }, neck: { x: 0.18, y: 0.52 }, back: { x: -0.85, y: 0.1 } },
  black: { head: { x: 0.16, y: -0.76, rot: 0.06 }, eyes: { x: 0.51, y: -0.13, gap: 0.56 }, neck: { x: 0.18, y: 0.52 }, back: { x: -0.72, y: 0.1 } },
  green: { head: { x: 0.14, y: -0.84, rot: 0.06 }, eyes: { x: 0.49, y: -0.13, gap: 0.54 }, neck: { x: 0.18, y: 0.52 }, back: { x: -0.76, y: 0.1 } },
  gold: { head: { x: 0.2, y: -0.72, rot: 0.08 }, eyes: { x: 0.51, y: -0.12, gap: 0.51 }, neck: { x: 0.22, y: 0.5 }, back: { x: -0.76, y: 0.1 } },
  // pájaros nuevos de la 2.0
  ice: { head: { x: 0.12, y: -0.78, rot: 0.06 }, eyes: { x: 0.47, y: -0.11, gap: 0.54 }, neck: { x: 0.16, y: 0.55 }, back: { x: -0.9, y: 0.12 } },
  electric: { head: { x: 0.22, y: -0.66, rot: 0.08 }, eyes: { x: 0.59, y: 0.05, gap: 0.54 }, neck: { x: 0.3, y: 0.62 }, back: { x: -0.85, y: 0.25 } },
  ninja: { head: { x: 0.3, y: -0.92, rot: 0.1 }, hat: 0.92, eyes: { x: 0.45, y: -0.22, gap: 0.6 }, neck: { x: 0.36, y: 0.45 }, back: { x: -0.45, y: 0.1 }, body: 0.9 },
  gravity: { head: { x: 0.1, y: -0.8, rot: 0.04 }, eyes: { x: 0.33, y: -0.3, gap: 0.55 }, neck: { x: 0.2, y: 0.46 }, back: { x: -0.8, y: 0.1 } },
  meteor: { head: { x: 0.06, y: -0.86, rot: 0.04 }, eyes: { x: 0.19, y: -0.28, gap: 0.6 }, neck: { x: 0.16, y: 0.46 }, back: { x: -0.86, y: 0.05 } },
  // 3.0: Fénix (arte ancho por la cola: el cuerpo queda a la derecha)
  phoenix: { head: { x: 0.3, y: -0.62, rot: 0.06 }, hat: 0.85, eyes: { x: 0.52, y: -0.12, gap: 0.46 }, neck: { x: 0.34, y: 0.5 }, back: { x: -0.4, y: 0.1 }, body: 0.85 },
};

/**
 * Anclaje completo de un pájaro (mezcla con el de por defecto).
 * 4.0: con un aspecto completo (look 'skin4_*') mandan los anclajes del ASPECTO, porque el dibujo ya no es el del pájaro.
 */
export function anchorFor(birdId, look = null) {
  const a = (look && skin4Anchor(look)) || BIRD_ANCHORS[birdId] || {};
  return {
    ...DEFAULT_ANCHOR,
    ...a,
    head: { ...DEFAULT_ANCHOR.head, ...(a.head || {}) },
    eyes: { ...DEFAULT_ANCHOR.eyes, ...(a.eyes || {}) },
    neck: { ...DEFAULT_ANCHOR.neck, ...(a.neck || {}) },
    back: { ...DEFAULT_ANCHOR.back, ...(a.back || {}) },
  };
}

/**
 * Colocación de cada sombrero/accesorio respecto a su punto de anclaje.
 *   at:     'head' | 'eyes' | 'eye' | 'neck' | 'back' | 'center'
 *   w:      ancho de la imagen en radios (r)
 *   ox/oy:  desplazamiento extra (r)   ·  origin: origen de la imagen (0..1)
 *   behind: se dibuja DETRÁS del pájaro    ·  rot: giro extra (rad)
 *   flip:   voltea la imagen (arte que mira a la izquierda)  ·  glass: copia translúcida delante (cascos de cristal)
 */
export const ITEM_PLACEMENT = {
  hat_crown: { at: 'head', w: 1.05, origin: [0.5, 0.88] },
  hat_wizard: { at: 'head', w: 1.35, origin: [0.5, 0.9], ox: -0.05 },
  hat_knight: { at: 'head', w: 1.35, origin: [0.5, 0.62], oy: 0.05 },
  hat_santa: { at: 'head', w: 1.4, origin: [0.48, 0.82] },
  hat_pirate: { at: 'head', w: 1.6, origin: [0.5, 0.8] },
  // casco espacial: detrás del pájaro + copia translúcida delante (cristal), así el pájaro se ve dentro
  hat_space: { at: 'center', w: 2.5, origin: [0.5, 0.5], ox: 0.06, oy: -0.14, behind: true, glass: 0.38 },
  // crop: [x, y, w, h] en fracciones de la imagen (el barboquejo del arte taparía la cara)
  hat_explorer: { at: 'head', w: 1.65, origin: [0.5, 0.82], crop: [0, 0, 1, 0.72] },
  hat_bunny: { at: 'head', w: 1.15, origin: [0.5, 0.9], oy: 0.08 },
  hat_detective: { at: 'head', w: 1.55, origin: [0.5, 0.8] },
  hat_viking: { at: 'head', w: 1.75, origin: [0.5, 0.75], oy: 0.04 },
  acc_sunglasses: { at: 'eyes', w: 1.28, origin: [0.5, 0.45] },
  acc_futureglasses: { at: 'eyes', w: 1.34, origin: [0.5, 0.45] },
  acc_monocle: { at: 'eye', w: 0.62, origin: [0.5, 0.36] },
  acc_backpack: { at: 'back', w: 1.0, origin: [0.6, 0.5], behind: true, ox: -0.04 },
  acc_wings: { at: 'center', w: 3.0, origin: [0.5, 0.62], behind: true, ox: -0.1, oy: -0.12 },
  acc_cape: { at: 'back', w: 1.55, origin: [0.8, 0.25], behind: true, ox: 0.55, oy: -0.4 },
  acc_scarf: { at: 'neck', w: 1.25, origin: [0.5, 0.3] },
  acc_necklace: { at: 'neck', w: 0.68, origin: [0.5, 0.05], oy: -0.14 },
  acc_headphones: { at: 'head', w: 1.9, origin: [0.5, 0.18], ox: 0.05, oy: -0.02 },
  acc_jetpack: { at: 'back', w: 1.0, origin: [0.62, 0.45], behind: true, ox: 0.1 },
  // 3.0: cosméticos secretos de exploración
  hat_miner: { at: 'head', w: 1.45, origin: [0.5, 0.78] },
  acc_medallion: { at: 'neck', w: 0.74, origin: [0.5, 0.05], oy: -0.16 },
};

export const DEFAULT_PLACEMENT = {
  hat: { at: 'head', w: 1.3, origin: [0.5, 0.85] },
  accessory: { at: 'neck', w: 1.2, origin: [0.5, 0.4] },
  // 4.0: colocación por defecto de cada sub-ranura (afínala por item en ITEM_PLACEMENT o con registerPlacement)
  glasses: { at: 'eyes', w: 1.25, origin: [0.5, 0.5] },
  face: { at: 'eyes', w: 1.0, origin: [0.5, 0.1], oy: 0.2 },
  neck: { at: 'neck', w: 1.2, origin: [0.5, 0.4] },
  back: { at: 'back', w: 1.5, origin: [0.7, 0.5], behind: true },
};

/** 4.0: colocación de un item nuevo sin editar la tabla (los catálogos v4 lo llaman al cargarse) */
export function registerPlacement(id, placement) {
  if (id && placement && !ITEM_PLACEMENT[id]) ITEM_PLACEMENT[id] = placement;
}

/** Posición local (en px) del anclaje de un item para un pájaro de radio r */
export function placeItem(item, birdId, r, look = null) {
  const a = anchorFor(birdId, look);
  // 4.0: un item puede traer su colocación en el propio catálogo (item.placement)
  const p = ITEM_PLACEMENT[item.id] || item.placement || DEFAULT_PLACEMENT[item.slot] || DEFAULT_PLACEMENT.accessory;
  let x = 0;
  let y = 0;
  let rot = 0;
  let scale = 1;
  if (p.at === 'head') {
    x = a.head.x;
    y = a.head.y;
    rot = a.head.rot || 0;
    scale = a.hat || 1;
  } else if (p.at === 'eyes') {
    x = a.eyes.x;
    y = a.eyes.y;
    scale = Math.max(0.7, a.eyes.gap / 0.52);
  } else if (p.at === 'eye') {
    x = a.eyes.x + a.eyes.gap / 2;
    y = a.eyes.y;
    scale = Math.max(0.75, (a.eyeR || 0.22) / 0.22);
  } else if (p.at === 'neck') {
    x = a.neck.x;
    y = a.neck.y;
    scale = a.body || 1;
  } else if (p.at === 'back') {
    x = a.back.x;
    y = a.back.y;
    scale = a.body || 1;
  } else {
    scale = a.body || 1;
  }
  return {
    x: (x + (p.ox || 0)) * r,
    y: (y + (p.oy || 0)) * r,
    rot: rot + (p.rot || 0),
    width: p.w * r * scale,
    origin: p.origin || [0.5, 0.5],
    behind: !!p.behind,
    glass: p.glass || 0,
    crop: p.crop || null,
    flip: !!p.flip, // 4.0: el arte mira a la izquierda → se voltea (origin ya va en el espacio volteado)
  };
}

export default { BIRD_ANCHORS, DEFAULT_ANCHOR, ITEM_PLACEMENT, anchorFor, placeItem };
