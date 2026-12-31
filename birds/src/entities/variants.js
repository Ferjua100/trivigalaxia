// Aplicación de VARIANTES a un enemigo (fundación 4.0). Lo usa entities/Enemy.js; nadie más tiene que llamarlo.
//   variantStats(def, data)  → {variant, hpMul, scale, pointsMul}   (antes de crear el cuerpo)
//   variantBehaviors(def)    → lista de comportamientos extra [{id, ...cfg}] (variante + mods)
//   decorateVariant(enemy)   → aura, insignia y tinte (después de crear el sprite)
// Datos: data/variants.js. Comportamientos: entities/behaviors/v4variants.js (+ v4elites.js para los mods).
import { DEPTHS } from '../config/constants.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { getVariant } from '../data/variants.js';

/** Variante efectiva de una entrada de nivel: la suya, o la del tipo (data.variant: los enemigos de élite nacen élite) */
export function variantOf(def, data) {
  const id = (def && def.variant) || (data && data.variant) || 'normal';
  return getVariant(id);
}

export function variantBehaviors(def, data) {
  const v = variantOf(def, data);
  const out = [];
  // los JEFES no heredan comportamientos de variante ni modificadores (sus fases extra las decide cada jefe)
  if (def && def.type === 'boss') return out;
  if (v.behavior) out.push({ id: v.behavior, ...(v.cfg || {}), ...((def && def.variantCfg) || {}) });
  // barra de vida de las variantes (se ve tras el primer golpe: así se nota la coraza, el escudo o la curación)
  if (v.id !== 'normal' && v.hud !== false) out.push({ id: 'variantHud', color: v.aura ? v.aura.color : 0xffffff });
  const list = (m) => (Array.isArray(m) ? m : m ? [m] : []);
  // modificadores: los de la variante + los del TIPO (data.mods: enemigos de élite) + los de la entrada del nivel
  const mods = [...list(v.mods), ...list(data && data.mods), ...list(def && def.mods)];
  for (const m of mods) out.push(typeof m === 'string' ? { id: m } : m);
  return out;
}

/** Aura que late detrás del enemigo, insignia sobre la cabeza y tinte suave. Todo se limpia con el enemigo. */
export function decorateVariant(enemy) {
  const v = enemy.variantDef;
  if (!v || v.id === 'normal') return;
  const s = enemy.scene;
  const r = enemy.radius;
  if (v.aura) {
    PlaceholderFactory.ensure(s, 'fx_variant_aura');
    const img = s.add.image(enemy.x, enemy.y, 'fx_variant_aura').setDepth(DEPTHS.enemies - 0.5).setTint(v.aura.color).setAlpha(v.aura.alpha ?? 0.5).setBlendMode('ADD');
    const base = (r * 3.3) / 128;
    img.setScale(base);
    enemy.attach(img, { follow: 'body', inheritAlpha: true });
    enemy.variantAura = img;
    // latido SIN tween (un tween infinito sobre un adorno que se destruye con el enemigo se quedaría vivo):
    // lo anima `variantHud.update` con el reloj de juego
    enemy.variantAuraBase = base;
    enemy.variantAuraPulse = v.aura.pulse ?? 0.1;
  }
  if (v.badge) {
    PlaceholderFactory.ensure(s, v.badge);
    const b = s.add.image(enemy.x, enemy.y, v.badge).setDepth(DEPTHS.enemies + 3);
    const size = Math.max(26, r * 0.8);
    b.setScale(size / 64);
    // encima de la cabeza DIBUJADA (hay artes más altos que su cuerpo físico: el Explosivo gigante, el Espejo…)
    const sp = enemy.sprite;
    const head = sp && sp.displayHeight ? sp.displayHeight * sp.originY : r;
    const dy = -Math.max(r * 1.45, Math.min(head, r * 2.6) + size * 0.3);
    enemy.attach(b, { dx: 0, dy, follow: 'body', inheritAlpha: true });
    enemy.variantBadge = b;
    enemy.variantBadgeDy = dy;
  }
  if (v.tint != null) enemy.variantTint = v.tint;
}

export default { variantOf, variantBehaviors, decorateVariant };
