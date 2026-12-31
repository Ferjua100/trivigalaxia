// ASPECTOS COMPLETOS 4.0 (dueño: agente cosmetics): skin4_* SUSTITUYEN el sprite del pájaro (arte entero mirando a la
// derecha). El pájaro conserva radio, habilidad y física: solo cambia el dibujo.
//
// Cómo encaja sin tocar entities/Bird.js: Bird.fitSprite fija escala y origen con la textura BASE (ancho = 2,36 r,
// centro del cuerpo a 1,1 r del borde inferior). Aquí se compone un lienzo '<base>__cos_skin4_x' con la MISMA escala
// de píxeles por radio que la textura base y con el centro del cuerpo del aspecto exactamente donde cae el punto de
// origen del sprite; así basta `sprite.setTexture(clave)` y todo lo demás (aplastamiento, giro, colisiones) sigue
// valiendo. El lienzo es mayor que la textura base cuando el aspecto sobresale (cuernos, capa, alas).
//
// SKIN4[look] = {
//   fit: [bx, by, br]      centro del cuerpo (fracción del ancho / alto del arte) y radio (fracción del ANCHO)
//   head: [fx, fy]         punto donde se apoya un sombrero      eyes: [fx, fy, separación (fracción del ancho)]
//   neck / back: [fx, fy]  (opcionales)                          hat: escala de sombreros
//   blocks: ['hat', …]     ranuras que este aspecto NO deja ver (ya trae casco, corona…)  → ui/cosmetics/compat.js
//   cropB: fracción inferior del arte que se descarta (sombra de suelo)
//   aura: capa de partículas viva (formato de SKIN_AURAS en skins.js)      alpha: transparencia ondulante [min, max]
// }

export const SKIN4 = {
  skin4_samurai: { fit: [0.6, 0.62, 0.36], head: [0.6, 0.2], eyes: [0.64, 0.53, 0.18], blocks: ['hat'], why: 'ya lleva su casco de samurái' },
  skin4_astronaut: { fit: [0.54, 0.53, 0.4], head: [0.56, 0.06], eyes: [0.64, 0.5, 0.17], blocks: ['hat', 'glasses', 'face'], why: 'va dentro de su casco espacial' },
  skin4_vampire: { fit: [0.56, 0.52, 0.33], head: [0.6, 0.07], eyes: [0.64, 0.36, 0.21], neck: [0.62, 0.7] },
  skin4_pharaoh: { fit: [0.55, 0.6, 0.38], head: [0.58, 0.1], eyes: [0.62, 0.47, 0.2], blocks: ['hat'], why: 'ya lleva su tocado de faraón' },
  skin4_knight: { fit: [0.56, 0.6, 0.36], head: [0.56, 0.2], eyes: [0.66, 0.56, 0.17], blocks: ['hat', 'glasses', 'face'], why: 'lleva la armadura cerrada' },
  skin4_dragon: { fit: [0.61, 0.57, 0.35], head: [0.66, 0.15], eyes: [0.74, 0.42, 0.2] },
  skin4_robot: { fit: [0.53, 0.64, 0.36], head: [0.55, 0.3], eyes: [0.76, 0.49, 0.24], blocks: ['hat'], why: 'ya lleva antena y sirena', aura: { tex: 'fx_cos_spark', size: [0.3, 0], life: 450, rate: 300, spread: 0.95, add: true, tints: [0x00e5ff, 0x80deea], alpha: [1, 0.2] } },
  skin4_rainbow: { fit: [0.57, 0.67, 0.33], head: [0.6, 0.4], eyes: [0.74, 0.58, 0.19], aura: { tex: 'fx_cos_dot', size: [0.26, 0.05], life: 700, rate: 150, spread: 1.0, add: true, tints: [0xff5252, 0xffab40, 0xffee58, 0x69f0ae, 0x40c4ff, 0x7c4dff], alpha: [0.9, 0] } },
  skin4_ghost: { fit: [0.52, 0.52, 0.35], head: [0.56, 0.2], eyes: [0.69, 0.46, 0.2], cropB: 0.08, alpha: [0.72, 0.95], aura: { tex: 'fx_cos_dot', size: [0.7, 0.2], life: 900, rate: 150, speedY: [-40, -15], speedX: [-30, -5], spread: 0.6, tints: [0xdcecff, 0xffffff], alpha: [0.45, 0] } },
  skin4_gold: { fit: [0.52, 0.57, 0.36], head: [0.5, 0.2], eyes: [0.71, 0.5, 0.2], aura: { tex: 'fx_cos_spark', size: [0, 0.42], yoyo: true, life: 600, rate: 190, spread: 1.0, add: true, tints: [0xfff59d, 0xffffff, 0xffd54f], alpha: [1, 0.3] } },
  skin4_diamond: { fit: [0.58, 0.6, 0.35], head: [0.6, 0.26], eyes: [0.72, 0.5, 0.2], aura: { tex: 'fx_cos_spark', size: [0, 0.5], yoyo: true, life: 500, rate: 150, spread: 1.0, add: true, tints: [0xffffff, 0xb3e5fc, 0xe1f5fe], alpha: [1, 0.3] } },
  skin4_cosmic: { fit: [0.57, 0.6, 0.36], head: [0.6, 0.28], eyes: [0.74, 0.5, 0.27], aura: { tex: 'fx_cos_spark', size: [0, 0.38], yoyo: true, life: 700, rate: 130, spread: 1.15, add: true, tints: [0xffffff, 0xb388ff, 0x80d8ff, 0xff80ab], alpha: [1, 0.2] } },
  // exclusivos del endgame
  skin4_ignar: { fit: [0.58, 0.62, 0.36], head: [0.6, 0.33], eyes: [0.74, 0.52, 0.24], aura: { tex: 'fx_flame', size: [0.5, 0.1], life: 600, rate: 90, speedY: [-90, -40], spread: 0.75, add: true, alpha: [0.9, 0] } },
  skin4_titan: { fit: [0.58, 0.6, 0.36], head: [0.6, 0.31], eyes: [0.72, 0.5, 0.26], aura: { tex: 'fx_cos_dot', size: [0.22, 0.04], life: 800, rate: 170, speedY: [-50, -15], spread: 0.95, add: true, tints: [0x1de9b6, 0x64ffda], alpha: [0.9, 0] } },
  skin4_chaos: { fit: [0.6, 0.57, 0.36], head: [0.62, 0.3], eyes: [0.73, 0.47, 0.28], aura: { tex: 'fx_cos_rect', size: [0.26, 0.1], life: 420, rate: 110, speedX: [-60, 60], spread: 1.05, add: true, tints: [0xff2d95, 0x00e5ff, 0xb388ff], alpha: [1, 0] } },
  skin4_astrion: { fit: [0.52, 0.67, 0.36], head: [0.36, 0.3], eyes: [0.7, 0.5, 0.22], blocks: ['hat'], why: 'ya lleva la corona de Astrion', aura: { tex: 'fx_cos_spark', size: [0, 0.5], yoyo: true, life: 650, rate: 110, spread: 1.2, add: true, tints: [0xfff59d, 0xffffff, 0xffd54f], alpha: [1, 0.3] } },
  skin4_darkphoenix: { fit: [0.6, 0.63, 0.36], head: [0.62, 0.37], eyes: [0.72, 0.5, 0.24], aura: { tex: 'fx_flame', size: [0.5, 0.1], life: 650, rate: 100, speedY: [-80, -35], spread: 0.8, add: true, tints: [0xb388ff, 0x7c4dff, 0xea80fc], alpha: [0.9, 0] } },
  skin4_kraken: { fit: [0.6, 0.62, 0.36], head: [0.62, 0.33], eyes: [0.71, 0.5, 0.22], aura: { tex: 'fx_cos_shard', size: [0.3, 0.05], life: 650, rate: 160, spread: 1.0, add: true, tints: [0x80deea, 0x1de9b6, 0xffffff], rotate: true, alpha: [0.9, 0] } },
};

export const isSkin4 = (look) => !!(look && SKIN4[look]);

const META = new Map(); // clave de textura → {cx, cy, r, look}

/** Datos del lienzo de un aspecto 4.0 ya creado: {cx, cy (centro del cuerpo en px del lienzo), r, look} o null */
export function skin4Meta(textureKey) {
  return META.get(textureKey) || null;
}

/** Anclajes (en radios, como ui/cosmetics/anchors.js) de un aspecto 4.0, o null si no es uno */
export function skin4Anchor(look) {
  const d = SKIN4[look];
  if (!d) return null;
  const [bx, by, br] = d.fit;
  const asp = d.aspect || 1; // alto / ancho del arte (se rellena al crear la textura; 1 hasta entonces)
  const pt = (p, def) => (p ? { x: (p[0] - bx) / br, y: ((p[1] - by) * asp) / br } : def);
  const eyes = pt(d.eyes, { x: 0.46, y: -0.1 });
  return {
    head: { ...pt(d.head, { x: 0.12, y: -0.86 }), rot: d.headRot ?? 0.04 },
    hat: d.hat || 1,
    eyes: { ...eyes, gap: d.eyes ? d.eyes[2] / br : 0.52 },
    eyeR: d.eyeR || 0.22,
    neck: pt(d.neck, { x: 0.2, y: 0.5 }),
    back: pt(d.back, { x: -0.8, y: 0.08 }),
    body: 1,
  };
}

/**
 * Crea (o reutiliza) el lienzo de un aspecto 4.0 para la textura base de un pájaro. Devuelve la clave o null.
 * @param {Phaser.Scene} scene
 * @param {string} baseKey textura base del pájaro ('bird_red'…): fija la escala de píxeles por radio
 * @param {string} look 'skin4_samurai'…
 */
export function makeSkin4Texture(scene, baseKey, look) {
  const d = SKIN4[look];
  if (!d || !scene.textures.exists(baseKey) || !scene.textures.exists(look)) return null;
  const key = `${baseKey}__cos_${look}`;
  if (scene.textures.exists(key)) return key;
  try {
    const base = scene.textures.get(baseKey).getSourceImage();
    const art = scene.textures.get(look).getSourceImage();
    const w = base.width || 1;
    const h = base.height || 1;
    const sw = art.width || 1;
    const sh = art.height || 1;
    d.aspect = sh / sw;
    const [bx, by, br] = d.fit;
    const rb = w / 2.36; // px por radio en la textura base
    const oy = Math.min(0.7, Math.max(0.3, 1 - (1.1 * w) / (2.36 * h))); // origen de Bird.fitSprite
    const dyB = h - 1.1 * rb - oy * h; // centro del cuerpo respecto al punto de origen (px)
    const k = rb / (br * sw);
    const cropB = d.cropB || 0;
    const left = bx * sw * k;
    const right = (1 - bx) * sw * k;
    const top = by * sh * k;
    const bottom = (1 - by - cropB) * sh * k;
    const W = Math.ceil(2 * Math.max(left, right)) + 2;
    const H = Math.ceil(Math.max((top - dyB) / oy, (bottom + dyB) / (1 - oy))) + 2;
    const cx = W / 2;
    const cy = oy * H + dyB;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const srcH = sh * (1 - cropB);
    ctx.drawImage(art, 0, 0, sw, srcH, cx - left, cy - top, sw * k, srcH * k);
    scene.textures.addCanvas(key, c);
    META.set(key, { cx, cy, r: rb, look });
    return key;
  } catch (e) {
    console.warn('[skins4] no se pudo crear el aspecto', look, baseKey, e);
    return null;
  }
}

export default { SKIN4, isSkin4, makeSkin4Texture, skin4Meta, skin4Anchor };
