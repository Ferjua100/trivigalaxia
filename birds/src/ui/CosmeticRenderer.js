// Renderizador de COSMÉTICOS por ranuras (dueño: agente cosmetics).
// Viste a cualquier sprite de pájaro con lo equipado (save.cosmetics.equipped[birdId]):
//   - skin:      textura compuesta (ui/cosmetics/skins.js) + aura viva de partículas; aspectos v1 = recoloreado
//                v1 + accesorio dibujado (ui/cosmetics/legacy.js), idénticos a la v1.
//   - hat/accessory: imagen 'hat_*' / 'acc_*' (manifest o dibujo procedural) anclada por pájaro
//                (ui/cosmetics/anchors.js), con partes animadas (alas, capa, orejas, llamas del propulsor)
//                y destellos animados en los objetos LEGENDARIOS.
//   - trail / impact: los lanza systems/CosmeticsSystem.js en partida (ui/cosmetics/effects.js).
//
// API pública:
//   renderCosmetics(scene, sprite, birdId, radius?, equipped?) → handle | null
//       handle = {birdId, equipped, items, skinItem, trail (color de la estela de puntos), trailItem, impactItem,
//                 setFlying(bool), refresh(), destroy()}
//   makeCosmeticPreview(scene, x, y, birdId, equippedOverride?, size=120) → Container (con animación idle)
//       container.setEquipped(eq) para cambiar lo que lleva; container.bird = imagen del pájaro
//   demoTrail(scene, x, y, itemId, {width, height, birdId, depth, parent}) → Container (bucle; destroy() para parar)
//   demoImpact(scene, x, y, itemId, {r, depth}) → duración en ms
//   resolveEquipped(birdId, override?) → {hat, accessory, skin, trail, impact}
// 4.0 (docs/V4_SPEC.md §2):
//   - CAPAS por ranura con anclajes por pájaro Y por aspecto (ui/cosmetics/anchors.js + skins4.js): espalda DETRÁS del
//     cuerpo; cuello, cara, gafas y sombrero DELANTE, en ese orden. Giran, se aplastan y se ocultan con el sprite.
//   - Reglas de compatibilidad (ui/cosmetics/compat.js): lo tapado por un casco cerrado o por un aspecto con casco
//     no se dibuja. handle.hidden / preview.hidden = {ranura: {id, by, reason}}.
//   - Aspectos COMPLETOS skin4_* (sustituyen el sprite) y ranura AURA (objetos en órbita alrededor del pájaro).
//   - item.anim: 'flap' | 'cape' | 'sway' | 'float' | 'jet' | 'pulse' (animación de la pieza, más viva en vuelo).
//   demoTrail / demoImpact valen para los efectos 4.0 (trail4_* / impact4_*).
// Imágenes opcionales: textura item.texture (hat_*/acc_*) o cos_<itemId> del manifest sustituyen al dibujo.

import { getBird } from '../data/birds.js';
import { getCosmetic, equippedFor, textureKeyFor, SLOTS, WEARABLE_SLOTS, ACCESSORY_SLOTS } from '../data/cosmetics.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { placeItem } from './cosmetics/anchors.js';
import { makeSkinTexture, SKIN_AURAS } from './cosmetics/skins.js';
import { createTrail, playImpact, makeEmitter } from './cosmetics/effects.js';
import { visibleEquipped } from './cosmetics/compat.js';
import { SKIN4, skin4Meta } from './cosmetics/skins4.js';
import { drawAccessory, applySkinColor } from './cosmetics/legacy.js';
import './cosmetics/sfx.js';

const HEAD_OVERLAYS = ['crown', 'hat', 'cap', 'bow'];
const FACE_OVERLAYS = ['glasses', 'scarf'];

/** Lo que hay que dibujar: override completo (los huecos = nada) o lo equipado en el guardado */
export function resolveEquipped(birdId, override = null) {
  const base = override ? {} : equippedFor(birdId);
  const out = {};
  for (const s of SLOTS) out[s] = override ? override[s] || null : base[s] || null;
  // 4.0: un override 3.0 {accessory: id} se coloca en la sub-ranura de ese item
  const acc = override && override.accessory ? getCosmetic(override.accessory) : null;
  if (acc && SLOTS.includes(acc.slot) && !out[acc.slot]) out[acc.slot] = acc.id;
  return out;
}

/** Textura base de un sprite (sin el sufijo de aspecto '__…') */
function baseKeyOf(key) {
  return String(key || '').split('__')[0];
}

/** Centro del cuerpo del pájaro respecto al punto de origen del sprite (en px de mundo, sin girar) */
function bodyOffset(sprite) {
  const src = sprite.texture.getSourceImage();
  const w = src.width || 1;
  const h = src.height || 1;
  // 4.0: los aspectos completos guardan dónde quedó el centro del cuerpo en su lienzo
  const m = skin4Meta(sprite.texture.key);
  if (m) return { dx: (m.cx - sprite.originX * w) * sprite.scaleX, dy: (m.cy - sprite.originY * h) * sprite.scaleY };
  const cyImg = h - (1.1 * w) / 2.36;
  return { dx: (w / 2 - sprite.originX * w) * sprite.scaleX, dy: (cyImg - sprite.originY * h) * sprite.scaleY };
}

// ---------------------------------------------------------------------------
// Construcción de las piezas (sombrero, accesorio, accesorio v1) en dos contenedores: detrás y delante
// ---------------------------------------------------------------------------
function buildParts(scene, birdId, r, eq, back, front, look = null) {
  const parts = [];
  // 4.0: una pieza por ranura visible, pintadas de atrás hacia delante (espalda, cuello, cara, gafas, sombrero)
  for (const slot of WEARABLE_SLOTS) {
    const item = eq[slot] ? getCosmetic(eq[slot]) : null;
    if (!item) continue;
    const key = textureKeyFor(item);
    PlaceholderFactory.ensure(scene, key);
    const pl = placeItem(item, birdId, r, look);
    const img = scene.add.image(pl.x, pl.y, key).setOrigin(pl.origin[0], pl.origin[1]).setRotation(pl.rot).setFlipX(pl.flip);
    const src = img.texture.getSourceImage();
    const s = pl.width / Math.max(1, src.width || 1);
    img.setScale(s);
    if (pl.crop) img.setCrop(pl.crop[0] * src.width, pl.crop[1] * src.height, pl.crop[2] * src.width, pl.crop[3] * src.height);
    (pl.behind ? back : front).add(img);
    const part = { item, img, base: { x: pl.x, y: pl.y, rot: pl.rot, s }, extras: [], legendary: item.rarity === 'legendary' };
    if (pl.glass) {
      // cristal: copia translúcida delante del pájaro
      const glass = scene.add.image(pl.x, pl.y, key).setOrigin(pl.origin[0], pl.origin[1]).setRotation(pl.rot).setScale(s).setAlpha(pl.glass).setFlipX(pl.flip);
      front.add(glass);
    }
    // llamas animadas de la mochila propulsora (en las toberas)
    if (item.id === 'acc_jetpack') {
      PlaceholderFactory.ensure(scene, 'fx_flame');
      const fw = scene.textures.get('fx_flame').getSourceImage().width || 96;
      const dispW = (src.width || 1) * s;
      const dispH = (src.height || 1) * s;
      for (const nx of [0.28, 0.72]) {
        const fx = pl.x + (nx - pl.origin[0]) * dispW;
        const fy = pl.y + (0.9 - pl.origin[1]) * dispH;
        const fl = scene.add.image(fx, fy, 'fx_flame').setOrigin(0.5, 0.05).setFlipY(true).setBlendMode('ADD');
        const fs = (r * 0.34) / fw;
        fl.setScale(fs);
        back.add(fl);
        part.extras.push({ img: fl, s: fs });
      }
    }
    parts.push(part);
  }
  return parts;
}

/** Accesorio v1 (aspectos antiguos con overlay) como Graphics */
function buildLegacyOverlay(scene, legacy, r, eq, front) {
  if (!legacy || !legacy.overlay) return null;
  if (eq.hat && HEAD_OVERLAYS.includes(legacy.overlay)) return null; // el sombrero nuevo manda
  if (ACCESSORY_SLOTS.some((k) => eq[k]) && FACE_OVERLAYS.includes(legacy.overlay)) return null;
  const g = scene.add.graphics();
  drawAccessory(g, legacy.overlay, r, legacy.overlayColor);
  front.add(g);
  return g;
}

/** Animación por frame de las piezas (alas, capa, orejas, llamas, destellos legendarios) */
function animateParts(scene, parts, t, flying, r, front, state) {
  for (const p of parts) {
    const { img, base, item } = p;
    if (!img.scene) continue;
    switch (item.id) {
      case 'acc_wings': {
        const f = flying ? 0.03 : 0.006;
        img.setScale(base.s, base.s * (1 + (flying ? 0.22 : 0.08) * Math.sin(t * f)));
        break;
      }
      case 'acc_cape':
        img.setScale(base.s * (1 + 0.05 * Math.sin(t * 0.008)), base.s * (1 + (flying ? 0.12 : 0.03) * Math.sin(t * (flying ? 0.025 : 0.005))));
        img.setRotation(base.rot + (flying ? 0.25 : 0.04 * Math.sin(t * 0.004)));
        break;
      case 'hat_bunny':
        img.setRotation(base.rot + 0.06 * Math.sin(t * (flying ? 0.02 : 0.005)));
        break;
      case 'hat_wizard':
        img.setRotation(base.rot + 0.03 * Math.sin(t * 0.003));
        break;
      case 'acc_headphones':
        img.setScale(base.s * (1 + 0.015 * Math.sin(t * 0.02)));
        break;
      default:
        break;
    }
    // 4.0: animación declarada en el catálogo (item.anim)
    switch (item.anim) {
      case 'flap': {
        // alas: aletean (rápido en vuelo, despacio en reposo)
        const f = flying ? 0.032 : 0.0055;
        img.setScale(base.s * (1 + (flying ? 0.05 : 0.015) * Math.sin(t * f)), base.s * (1 + (flying ? 0.24 : 0.07) * Math.sin(t * f)));
        break;
      }
      case 'cape':
        // capas: ondean y se levantan con el viento del vuelo
        img.setScale(base.s * (1 + 0.04 * Math.sin(t * 0.008)), base.s * (1 + (flying ? 0.11 : 0.03) * Math.sin(t * (flying ? 0.026 : 0.005))));
        img.setRotation(base.rot + (flying ? 0.3 + 0.05 * Math.sin(t * 0.03) : 0.04 * Math.sin(t * 0.004)));
        break;
      case 'sway':
        img.setRotation(base.rot + (flying ? 0.07 : 0.035) * Math.sin(t * (flying ? 0.02 : 0.004)));
        break;
      case 'float':
        img.y = base.y + Math.sin(t * 0.004) * r * 0.06;
        img.setRotation(base.rot + 0.05 * Math.sin(t * 0.0027));
        break;
      case 'jet': {
        const j = flying ? 0.06 : 0.02;
        img.setScale(base.s * (1 + j * Math.sin(t * 0.05)), base.s * (1 + j * Math.cos(t * 0.043)));
        img.x = base.x + (flying ? (Math.random() - 0.5) * r * 0.04 : 0);
        break;
      }
      case 'pulse':
        img.setScale(base.s * (1 + 0.025 * Math.sin(t * 0.012)));
        break;
      default:
        break;
    }
    for (const ex of p.extras) {
      if (!ex.img.scene) continue;
      const k = (flying ? 1.7 : 0.8) * (0.85 + Math.random() * 0.3);
      ex.img.setScale(ex.s * (0.9 + Math.random() * 0.2), ex.s * k);
      ex.img.setAlpha(flying ? 1 : 0.85);
    }
  }
  // destellos animados en los objetos legendarios
  const legend = parts.filter((p) => p.legendary && p.img.scene);
  if (legend.length && t > state.nextGlint) {
    state.nextGlint = t + 700 + Math.random() * 900;
    const p = legend[Math.floor(Math.random() * legend.length)];
    const b = p.img;
    const dw = b.displayWidth;
    const dh = b.displayHeight;
    const gx = b.x + (Math.random() - b.originX) * dw * 0.9;
    const gy = b.y + (Math.random() - b.originY) * dh * 0.9;
    PlaceholderFactory.ensure(scene, 'fx_cos_spark');
    const sw = scene.textures.get('fx_cos_spark').getSourceImage().width || 48;
    const sp = scene.add.image(gx, gy, 'fx_cos_spark').setBlendMode('ADD').setScale(0).setTint(0xfffde7);
    front.add(sp);
    const to = (r * 0.5) / sw;
    scene.tweens.add({ targets: sp, scale: to, angle: 90, duration: 260, yoyo: true, ease: 'Sine.easeOut', onComplete: () => sp.destroy() });
  }
}

/** Crea el aura viva de un aspecto (emisor que sigue a `follow` o fijo en un contenedor) */
function makeAura(scene, look, r, { follow = null, legendary = false } = {}) {
  const A = SKIN_AURAS[look] || (SKIN4[look] && SKIN4[look].aura);
  if (!A) return null;
  const k = r / 26;
  const L = {
    tex: A.tex,
    life: A.life,
    rate: A.rate,
    spread: (A.spread || 1) * 26,
    add: A.add,
    tints: A.tints,
    rotate: A.rotate,
    alpha: A.alpha,
    max: legendary ? 40 : 26,
  };
  if (A.yoyo) L.twinkle = Math.max(A.size[0], A.size[1]) * 26;
  else L.size = [A.size[0] * 26, A.size[1] * 26];
  if (A.speedY) L.speedY = A.speedY;
  if (A.speedX) L.speedX = A.speedX;
  const e = makeEmitter(scene, L, k, follow ? { follow } : {});
  e.baseRate = A.rate * (legendary ? 0.75 : 1);
  e.frequency = e.baseRate * 2;
  e.auraAdd = !!A.add;
  return e;
}

// ---------------------------------------------------------------------------
// 4.0 — ranura AURA: objetos en ÓRBITA alrededor del pájaro (pasan por detrás y por delante del cuerpo)
// item.aura = {tex, n, radius (r), tilt (aplastamiento de la órbita), speed (rad/s), size (r), spin (rad/s), add,
//              twinkle, dust: [tintes]}
// ---------------------------------------------------------------------------
function buildOrbit(scene, item, r, back, front) {
  const A = item && item.aura;
  if (!A) return null;
  PlaceholderFactory.ensure(scene, A.tex);
  const w = scene.textures.get(A.tex).getSourceImage().width || 64;
  const s = ((A.size || 0.5) * r) / w;
  const imgs = [];
  for (let i = 0; i < (A.n || 3); i++) {
    const img = scene.add.image(0, 0, A.tex).setScale(s);
    if (A.add) img.setBlendMode('ADD');
    back.add(img);
    imgs.push({ img, side: -1 });
  }
  return { A, imgs, s, nextDust: 0 };
}

function animateOrbit(scene, orbit, t, flying, r, back, front) {
  if (!orbit) return;
  const { A, imgs, s } = orbit;
  const n = imgs.length;
  const sp = (A.speed || 1.5) * (flying ? 1.8 : 1) * 0.001;
  for (let i = 0; i < n; i++) {
    const o = imgs[i];
    if (!o.img.scene) continue;
    const a = t * sp + (i / n) * Math.PI * 2;
    const depth = Math.sin(a); // > 0: delante del pájaro
    o.img.setPosition(Math.cos(a) * (A.radius || 1.4) * r, depth * (A.radius || 1.4) * r * (A.tilt || 0.35) + r * 0.1);
    const side = depth >= 0 ? 1 : -1;
    if (side !== o.side) {
      o.side = side;
      (side > 0 ? front : back).add(o.img);
    }
    const tw = A.twinkle ? 0.85 + 0.15 * Math.sin(t * 0.01 + i * 2) : 1;
    o.img.setScale(s * (0.82 + 0.18 * depth) * tw);
    if (A.spin) o.img.setRotation(t * 0.001 * A.spin + i);
    o.img.setAlpha(depth >= 0 ? 1 : 0.8);
  }
  if (A.dust && t > orbit.nextDust) {
    orbit.nextDust = t + 260;
    const o = imgs[Math.floor(Math.random() * n)];
    if (o && o.img.scene) {
      PlaceholderFactory.ensure(scene, 'fx_cos_spark');
      const sw = scene.textures.get('fx_cos_spark').getSourceImage().width || 48;
      const sp2 = scene.add.image(o.img.x, o.img.y, 'fx_cos_spark').setBlendMode('ADD').setScale(0).setTint(A.dust[Math.floor(Math.random() * A.dust.length)]);
      (o.side > 0 ? front : back).add(sp2);
      scene.tweens.add({ targets: sp2, scale: (r * 0.4) / sw, duration: 220, yoyo: true, onComplete: () => sp2.destroy() });
    }
  }
}

// ---------------------------------------------------------------------------
// EN PARTIDA: vestir un sprite (lo llama ui/SkinRenderer.attachSkin desde Bird)
// ---------------------------------------------------------------------------
export function renderCosmetics(scene, sprite, birdId, radius = null, equipped = null) {
  if (!scene || !sprite || !sprite.texture) return null;
  const eq = resolveEquipped(birdId, equipped);
  const skinItem = eq.skin ? getCosmetic(eq.skin) : null;
  const any = SLOTS.some((s) => eq[s]);
  if (!any) return null;
  // 4.0: reglas de compatibilidad (lo tapado no se dibuja; sigue equipado)
  const { visible, hidden } = visibleEquipped(eq);

  const baseKey = baseKeyOf(sprite.texture.key);
  const baseScale = sprite.scaleX || 1;
  const r = radius || (sprite.displayWidth || 60) / 2.36; // con la textura BASE (antes de poner un aspecto completo)
  // 1) aspecto
  let full = false;
  if (skinItem && skinItem.legacy) {
    applySkinColor(scene, sprite, baseKey, skinItem);
  } else if (skinItem && skinItem.look) {
    const k = makeSkinTexture(scene, baseKey, skinItem.look, birdId);
    if (k) {
      sprite.setTexture(k);
      if (SKIN4[skinItem.look]) {
        full = true;
        sprite.setCrop(); // el recorte de la textura base (sombra del Fénix) no vale para el lienzo del aspecto
      }
    }
  }

  const back = scene.add.container(0, 0);
  const front = scene.add.container(0, 0);
  const look = skinItem && !skinItem.legacy ? skinItem.look : null;
  const parts = buildParts(scene, birdId, r, visible, back, front, full ? look : null);
  const legacyG = skinItem && skinItem.legacy ? buildLegacyOverlay(scene, skinItem, r, visible, front) : null;
  const aura = look ? makeAura(scene, look, r, { follow: sprite, legendary: skinItem.rarity === 'legendary' }) : null;
  const orbit = eq.aura ? buildOrbit(scene, getCosmetic(eq.aura), r, back, front) : null;
  const wob = full && SKIN4[look].alpha ? SKIN4[look].alpha : null;
  const state = { nextGlint: 0, flying: false, destroyed: false };

  const handle = {
    birdId,
    equipped: eq,
    visible,
    hidden,
    fullSkin: full,
    auraItem: eq.aura ? getCosmetic(eq.aura) : null,
    items: parts.map((p) => p.item),
    parts,
    skinItem,
    trailItem: eq.trail ? getCosmetic(eq.trail) : null,
    impactItem: eq.impact ? getCosmetic(eq.impact) : null,
    trail: skinItem ? skinItem.trail : null, // color de la estela de puntos v1
    sprite,
    back,
    front,
    aura,
    setFlying(on) {
      state.flying = !!on;
      if (aura && aura.scene) aura.frequency = on ? aura.baseRate : aura.baseRate * 2;
    },
    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      scene.events.off('postupdate', follow);
      if (back.scene) back.destroy();
      if (front.scene) front.destroy();
      if (aura && aura.scene) aura.destroy();
    },
  };
  // compatibilidad: el objeto devuelto también se comporta como el "skin" v1 para Bird (.trail)
  if (skinItem && skinItem.legacy) Object.assign(handle, { id: skinItem.id, overlay: skinItem.overlay, tint: skinItem.tint });

  const follow = () => {
    if (state.destroyed) return;
    if (!sprite.active || !sprite.scene) return handle.destroy();
    const off = bodyOffset(sprite);
    const cos = Math.cos(sprite.rotation);
    const sin = Math.sin(sprite.rotation);
    const x = sprite.x + off.dx * cos - off.dy * sin;
    const y = sprite.y + off.dx * sin + off.dy * cos;
    const sx = sprite.scaleX / baseScale;
    const sy = sprite.scaleY / baseScale;
    for (const [c, dz] of [[back, -0.003], [front, 0.003]]) {
      c.setPosition(x, y);
      c.setRotation(sprite.rotation);
      c.setScale(sx, sy);
      c.setVisible(sprite.visible);
      c.setAlpha(sprite.alpha);
      c.setDepth(sprite.depth + dz);
      c.setScrollFactor(sprite.scrollFactorX, sprite.scrollFactorY);
    }
    const t = scene.time.now;
    animateParts(scene, parts, t, state.flying, r, front, state);
    animateOrbit(scene, orbit, t, state.flying, r, back, front);
    if (wob && !scene.tweens.isTweening(sprite)) sprite.setAlpha(wob[0] + (wob[1] - wob[0]) * (0.5 + 0.5 * Math.sin(t * 0.004)));
    if (aura && aura.scene) {
      aura.setDepth(sprite.depth + (aura.auraAdd ? 0.002 : -0.002));
      aura.setScrollFactor(sprite.scrollFactorX, sprite.scrollFactorY);
      aura.followOffset.set(off.dx * cos - off.dy * sin, off.dx * sin + off.dy * cos);
      aura.visible = sprite.visible;
      // en el aire el aura no "persigue" con retraso: siempre alrededor del pájaro
    }
    // efecto vivo del fantasma: transparencia que ondula (sin pisar tweens de Bird, p.ej. al desaparecer)
    if (look === 'ghost' && !scene.tweens.isTweening(sprite)) sprite.setAlpha(0.8 + 0.15 * Math.sin(t * 0.004));
    if (look === 'crystal' && !scene.tweens.isTweening(sprite)) sprite.setAlpha(0.95);
  };
  follow();
  scene.events.on('postupdate', follow);
  scene.events.once('shutdown', () => handle.destroy());
  return handle;
}

// ---------------------------------------------------------------------------
// VISTA PREVIA (Tienda / Colección): pájaro vestido con animación idle
// ---------------------------------------------------------------------------
export function makeCosmeticPreview(scene, x, y, birdId, equippedOverride = null, size = 120) {
  const bird = getBird(birdId);
  const c = scene.add.container(x, y);
  const body = scene.add.container(0, 0);
  c.add(body);
  let parts = [];
  let aura = null;
  let orbit = null;
  let wob = null;
  const state = { nextGlint: 0 };
  let r = size / 2.36;

  const build = (eqOverride) => {
    body.removeAll(true);
    if (aura && aura.scene) aura.destroy();
    aura = null;
    const eq = resolveEquipped(birdId, eqOverride);
    c.equipped = eq;
    PlaceholderFactory.ensure(scene, bird.texture);
    const skinItem = eq.skin ? getCosmetic(eq.skin) : null;
    const img = scene.add.image(0, 0, bird.texture);
    const src = img.texture.getSourceImage();
    const w = src.width || 1;
    const h = src.height || 1;
    const s = size / w;
    img.setScale(s);
    r = (w * s) / 2.36;
    img.setOrigin(0.5, Phaser.Math.Clamp(1 - (r * 1.1) / (h * s), 0.3, 0.7));
    let full = false;
    if (skinItem && skinItem.legacy) applySkinColor(scene, img, bird.texture, skinItem);
    else if (skinItem && skinItem.look) {
      const k = makeSkinTexture(scene, bird.texture, skinItem.look, bird.id);
      if (k) {
        img.setTexture(k);
        full = !!SKIN4[skinItem.look];
      }
    }
    const { visible, hidden } = visibleEquipped(eq);
    c.visibleEquipped = visible;
    c.hidden = hidden;
    wob = full && SKIN4[skinItem.look].alpha ? SKIN4[skinItem.look].alpha : null;
    const back = scene.add.container(0, 0);
    const front = scene.add.container(0, 0);
    parts = buildParts(scene, bird.id, r, visible, back, front, full ? skinItem.look : null);
    orbit = eq.aura ? buildOrbit(scene, getCosmetic(eq.aura), r, back, front) : null;
    if (skinItem && skinItem.legacy) buildLegacyOverlay(scene, skinItem, r, visible, front);
    if (skinItem && skinItem.look) {
      aura = makeAura(scene, skinItem.look, r, { legendary: skinItem.rarity === 'legendary' });
      if (aura) {
        aura.frequency = aura.baseRate * 1.3;
        if (aura.auraAdd) body.add([back, img, front, aura]);
        else body.add([aura, back, img, front]);
      }
    }
    if (!aura) body.add([back, img, front]);
    c.bird = img;
    c.front = front;
    c.back = back;
    c.look = skinItem && skinItem.look;
  };
  build(equippedOverride);

  // respiración / saltito idle
  const t0 = Math.random() * 1000;
  const tick = (time) => {
    if (!c.scene) return scene.events.off('update', tick);
    const t = time + t0;
    const br = Math.sin(t * 0.004) * 0.035;
    body.setScale(1 + br, 1 - br);
    body.y = -Math.abs(Math.sin(t * 0.0022)) * r * 0.12;
    animateParts(scene, parts, time, !!c.flying, r, c.front, state);
    animateOrbit(scene, orbit, time, !!c.flying, r, c.back, c.front);
    if (c.look === 'ghost' && c.bird) c.bird.setAlpha(0.8 + 0.15 * Math.sin(t * 0.004));
    if (wob && c.bird) c.bird.setAlpha(wob[0] + (wob[1] - wob[0]) * (0.5 + 0.5 * Math.sin(t * 0.004)));
  };
  scene.events.on('update', tick);
  c.once('destroy', () => scene.events.off('update', tick));

  /** Cambia lo que lleva puesto (objeto completo {hat, accessory, skin, trail, impact} o null = guardado) */
  c.setEquipped = (eq) => {
    build(eq);
    return c;
  };
  c.radius = () => r;
  return c;
}

// ---------------------------------------------------------------------------
// DEMOS de estela e impacto (Tienda / Colección)
// ---------------------------------------------------------------------------
/**
 * Un pajarito vuela en bucle dejando la estela `itemId` (trail_*). Devuelve el contenedor (destroy() para parar).
 * opts: {width=260, height=90, birdId='red', depth, parent (Container donde meterlo)}
 */
export function demoTrail(scene, x, y, itemId, opts = {}) {
  const item = getCosmetic(itemId);
  const fx = item && item.slot === 'trail' ? item.fx : itemId;
  const W = opts.width || 260;
  const H = opts.height || 90;
  const root = scene.add.container(x, y);
  if (opts.depth != null) root.setDepth(opts.depth);
  if (opts.parent) opts.parent.add(root);
  const bird = getBird(opts.birdId || 'red');
  PlaceholderFactory.ensure(scene, bird.texture);
  const img = scene.add.image(0, 0, bird.texture);
  const br = opts.r || 18;
  img.setScale((br * 2.36) / (img.texture.getSourceImage().width || 1));
  const trail = createTrail(scene, img, fx, { r: br, legendary: item && item.rarity === 'legendary', autoUpdate: true, parent: root });
  root.add(img);
  const t0 = scene.time.now;
  const tick = (time) => {
    if (!root.scene) return scene.events.off('update', tick);
    const t = (time - t0) * 0.0016;
    const px = Math.sin(t) * W * 0.45;
    const py = Math.sin(t * 2) * H * 0.3;
    img.setPosition(px, py);
    img.setFlipX(Math.cos(t) < 0);
    img.rotation = Math.cos(t * 2) * 0.25 * (Math.cos(t) < 0 ? -1 : 1);
  };
  tick(t0);
  scene.events.on('update', tick);
  root.once('destroy', () => {
    scene.events.off('update', tick);
    if (trail) trail.destroy();
  });
  root.trail = trail;
  return root;
}

/** Reproduce el efecto de impacto `itemId` (impact_*) en (x, y). opts: {r=26, depth=1000, sound}. → ms */
export function demoImpact(scene, x, y, itemId, opts = {}) {
  const item = getCosmetic(itemId);
  const fx = item && item.slot === 'impact' ? item.fx : itemId;
  return playImpact(scene, x, y, fx, { r: opts.r || 26, depth: opts.depth != null ? opts.depth : 1000, legendary: item && item.rarity === 'legendary', sound: opts.sound, shake: opts.shake ?? false });
}

export default { renderCosmetics, makeCosmeticPreview, demoTrail, demoImpact, resolveEquipped };
