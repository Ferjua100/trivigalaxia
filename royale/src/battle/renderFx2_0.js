// =====================================================================================================================
// Renderizado de la Actualización 2.0 (lo usa battleRenderer.js): pistas de animación de las 48 cartas nuevas (aparición,
// ataque), efectos de cada mecánica (lengua, burbujas, túnel, huevo, portales del vacío, fantasmas, escudos de cristal,
// reloj, crecimiento, copia…), superposiciones de los estados nuevos (burbuja, vulnerable, ceguera, estatua, bajo tierra)
// y la capa de ambiente animado de las 12 arenas nuevas (partículas, niebla, relámpagos, glitch, rayos de luz, cáusticas
// y decoración animada). Solo canvas 2D sobre los sprites que ya hay; nada de esto toca la simulación.
// Movimiento reducido: sin sacudidas ni destellos, partículas al 30 % (las del ambiente también).
// Límites: ≤ 40 partículas de ambiente vivas y ≤ 16 por efecto de carta (rendererNotes de audio_renderer_new.json).
// =====================================================================================================================
import { AMBIENCES_2_0 } from '../audio/audioData2_0.js';
import { FIELD_W, FIELD_H, RIVER_TOP, RIVER_BOTTOM, TOWER_POS } from './arenaLayout.js';

import { BUILDING_SPAWN_FAMILY, BUILDING_SPAWN_COLORS, BUILDING_ATTACK_KIND, BUILDING_ATTACK_COLORS, installFxBuildings, drawTelegraphBuildings,
  buildingLook } from './renderFxBuildings.js';
import { installFxAnywhere, drawTelegraphAnywhere, anywhereLook, ANYWHERE_SPAWN_FAMILY, ANYWHERE_SPAWN_COLORS, ANYWHERE_MOVE_STYLE, ANYWHERE_ATTACK_KIND,
  ANYWHERE_ATTACK_COLORS } from './renderFxAnywhere.js';
import { ARENAS_ALTAS_SPAWN_FAMILY, ARENAS_ALTAS_SPAWN_COLORS, ARENAS_ALTAS_MOVE_STYLE, ARENAS_ALTAS_ATTACK_KIND, ARENAS_ALTAS_ATTACK_COLORS, installFxArenasAltas,
  drawUnderArenasAltas, drawOverArenasAltas } from './renderFxArenasAltas.js';
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOutBack = (k) => { const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
export const MAX_AMBIENT_PARTICLES = 40;
export const MAX_FX_PARTICLES = 16;

// ------------------------------------------------------------------ Decoración (decorLibrary)
export const DECOR_2_0 = {
  frogs: { emoji: '🐸', anim: 'hop' }, swampBubbles: { emoji: '💧', anim: 'rise' }, willowMoss: { emoji: '🌿', anim: 'sway' },
  dunes: { emoji: '🏜️', anim: 'none' }, sandSwirls: { emoji: '🌪️', anim: 'spin' }, camels: { emoji: '🐪', anim: 'bob' },
  barrels: { emoji: '🛢️', anim: 'bob' }, anchors: { emoji: '⚓', anim: 'none' }, parrots: { emoji: '🦜', anim: 'hop' },
  treasure: { emoji: '💰', anim: 'twinkle' }, sailboats: { emoji: '⛵', anim: 'bob' }, peaks: { emoji: '🏔️', anim: 'none' },
  thunderclouds: { emoji: '🌩️', anim: 'flicker' }, lightning: { emoji: '⚡', anim: 'flicker' }, goats: { emoji: '🐐', anim: 'hop' },
  eagles: { emoji: '🦅', anim: 'drift' }, prisms: { emoji: '🔷', anim: 'spin' }, blueGems: { emoji: '🔹', anim: 'twinkle' },
  crystalBalls: { emoji: '🔮', anim: 'pulse' }, sugarSkulls: { emoji: '💀', anim: 'bob' }, marigolds: { emoji: '🌼', anim: 'sway' },
  musicNotes: { emoji: '🎵', anim: 'rise' }, embers: { emoji: '🔥', anim: 'rise' }, sunflowers: { emoji: '🌻', anim: 'sway' },
  goldenEggs: { emoji: '🥚', anim: 'pulse' }, atoms: { emoji: '⚛️', anim: 'spin' }, portals: { emoji: '🌀', anim: 'spin' },
  dice: { emoji: '🎲', anim: 'bob' }, anvils: { emoji: '⚒️', anim: 'none' }, shields: { emoji: '🛡️', anim: 'none' },
  forgeSparks: { emoji: '✨', anim: 'flicker' }, laurels: { emoji: '🌿', anim: 'sway' }, goldStars: { emoji: '🌟', anim: 'twinkle' },
  harps: { emoji: '🎼', anim: 'rise' }, fish: { emoji: '🐠', anim: 'swim' }, shells: { emoji: '🐚', anim: 'none' },
  octopus: { emoji: '🐙', anim: 'bob' }, kelp: { emoji: '🌱', anim: 'sway' }, trophies: { emoji: '🏆', anim: 'twinkle' },
  crowns: { emoji: '👑', anim: 'twinkle' }, fireworks: { emoji: '🎆', anim: 'pulse' }, confetti: { emoji: '🎊', anim: 'fall' },
  pennants: { emoji: '🎏', anim: 'sway' },
  // ids ya conocidos que las arenas 2.0 también usan
  fireflies: { emoji: '✨', anim: 'twinkle' }, mushrooms: { emoji: '🍄', anim: 'none' }, cactus: { emoji: '🌵', anim: 'none' },
  statues: { emoji: '🗿', anim: 'none' }, palms: { emoji: '🌴', anim: 'sway' }, pines: { emoji: '🌲', anim: 'none' },
  crystals: { emoji: '💎', anim: 'twinkle' }, rainbows: { emoji: '🌈', anim: 'none' }, candles: { emoji: '🕯️', anim: 'flicker' },
  lanterns: { emoji: '🏮', anim: 'sway' }, ghosts: { emoji: '👻', anim: 'bob' }, torches: { emoji: '🔥', anim: 'flicker' },
  feathers: { emoji: '💨', anim: 'drift' }, stars: { emoji: '⭐', anim: 'twinkle' }, columns: { emoji: '🏛️', anim: 'none' },
  clouds: { emoji: '☁️', anim: 'drift' }, sun: { emoji: '☀️', anim: 'pulse' },
};
/** Emojis planos (para DECOR_EMOJI del fondo procedural). */
export const DECOR_EMOJI_2_0 = Object.fromEntries(Object.entries(DECOR_2_0).map(([k, v]) => [k, v.emoji]));

// ------------------------------------------------------------------ Apariciones (anim.spawn de las cartas 2.0)
// Familias: pop (salta con rebote), rise (sale del suelo), fade (aparece), drop (cae pesado), fly (llega volando),
// portal (sale girando de un portal), assemble (se monta de piezas), slide (entra desfilando).
const SPAWN_FAMILY = {
  hopIn: 'pop', shellPop: 'pop', bubbleBurstIn: 'pop', chestHop: 'pop', boxPop: 'pop', eggHatchPop: 'pop', crystalSprout: 'rise', confettiPuff: 'pop',
  danceIn: 'pop', saluteIn: 'pop', flameBloom: 'pop', lavaBurstIn: 'rise',
  shadowRise: 'rise', sandDigOut: 'rise', spireRise: 'rise', crystalThroneRise: 'rise', riseFromSand: 'rise', floatUp: 'rise', flagPlant: 'drop', burrowDown: 'rise',
  heatShimmerIn: 'fade', mistShipIn: 'fade', lanternLight: 'fade', lightFlashIn: 'fade', inkPuffIn: 'fade',
  cannonDrop: 'drop', hoofStomp: 'drop', lightningLand: 'drop', skyDropSlam: 'drop', starfallIn: 'drop',
  flapIn: 'fly', fireWingsUnfold: 'fly', cloudGallopIn: 'fly',
  portalStepOut: 'portal', clockPortalIn: 'portal', whirlpoolIn: 'portal', waveSplashIn: 'portal',
  facetAssemble: 'assemble', ringsAssemble: 'assemble', gearsAssemble: 'assemble', constellationForm: 'assemble',
  marchIn: 'slide', fanfareIn: 'pop',
  ...BUILDING_SPAWN_FAMILY,   // edificios 2.0 (renderFxBuildings.js)
  ...ANYWHERE_SPAWN_FAMILY,  // «a cualquier sitio» (renderFxAnywhere.js)
  ...ARENAS_ALTAS_SPAWN_FAMILY,   // 3.8 cartas nuevas de las arenas 9–20 (renderFxArenasAltas.js)
};
const SPAWN_COLORS = {
  hopIn: ['#aed581', '#c6ff00', '#ffffff'], shellPop: ['#a5d6a7', '#c5e1a5'], bubbleBurstIn: ['#b3e5fc', '#e1bee7', '#ffffff'], shadowRise: ['#7e57c2', '#b39ddb', '#311b92'],
  sandDigOut: ['#ffe0b2', '#d7ccc8', '#ffcc80'], heatShimmerIn: ['#fff3e0', '#ffe082'], burrowDown: ['#8d6e63', '#a1887f', '#6d4c41'], cannonDrop: ['#bdbdbd', '#ffcc80'],
  flapIn: ['#66bb6a', '#ffee58', '#ef5350'], waveSplashIn: ['#80deea', '#ffffff', '#4dd0e1'], mistShipIn: ['#e0f7fa', '#b2ebf2', '#ffffff'], hoofStomp: ['#d7ccc8', '#bcaaa4'],
  spireRise: ['#90a4ae', '#ffee58'], lightningLand: ['#fff59d', '#b3e5fc', '#ffffff'], crystalSprout: ['#e1bee7', '#ce93d8', '#ffffff'], facetAssemble: ['#b3e5fc', '#e1bee7', '#ffffff'],
  lightFlashIn: ['#ffffff', '#fff59d'], crystalThroneRise: ['#ce93d8', '#b39ddb', '#ffffff'], danceIn: ['#ffb74d', '#ffd54f', '#f48fb1'], lanternLight: ['#ffcc80', '#fff59d'],
  confettiPuff: ['#ffb74d', '#81d4fa', '#f48fb1', '#fff59d'], chestHop: ['#ffd54f', '#8d6e63'], eggHatchPop: ['#ffd54f', '#ff8a65', '#ffffff'], flameBloom: ['#ffab40', '#ff7043', '#fff59d'],
  fireWingsUnfold: ['#ff7043', '#ffd54f', '#fff59d'], boxPop: ['#18ffff', '#ea80fc', '#ffffff'], ringsAssemble: ['#7c4dff', '#18ffff'], portalStepOut: ['#7c4dff', '#311b92', '#ea80fc'],
  gearsAssemble: ['#ffca28', '#a1887f'], marchIn: ['#ffd180', '#d7ccc8'], skyDropSlam: ['#d7ccc8', '#ffffff', '#ffcc80'], lavaBurstIn: ['#ff7043', '#ffab40', '#5d4037'],
  cloudGallopIn: ['#ffffff', '#fff59d'], starfallIn: ['#fff59d', '#ffffff', '#b388ff'], constellationForm: ['#b388ff', '#82b1ff', '#ffffff'], floatUp: ['#80deea', '#ffffff'],
  inkPuffIn: ['#37474f', '#546e7a', '#90a4ae'], riseFromSand: ['#ffe0b2', '#80deea'], whirlpoolIn: ['#4dd0e1', '#006064', '#ffffff'], fanfareIn: ['#ffd54f', '#ffffff'],
  saluteIn: ['#ffd54f', '#e0e0e0'], flagPlant: ['#ffd54f', '#d7ccc8'], clockPortalIn: ['#ffe082', '#b388ff', '#ffffff'],
  ...BUILDING_SPAWN_COLORS,
  ...ANYWHERE_SPAWN_COLORS,
  ...ARENAS_ALTAS_SPAWN_COLORS,
};
/** Estilos de aparición 2.0 (mismo contrato que SPAWN_STYLE del renderizador): k 0..1 → {drop, sx, sy, alpha, offX, offY}. */
export function spawnStyles2_0(getS) {
  const fam = {
    pop: (k) => { const q = 0.2 + 0.8 * easeOutBack(Math.min(1, k * 1.3)); return { sx: q, sy: q, offY: -Math.sin(Math.min(1, k) * Math.PI) * getS() * 0.4 }; },
    rise: (k) => ({ sx: 0.85 + 0.15 * k, sy: Math.max(0.05, easeOutBack(k)), alpha: Math.min(1, 0.25 + k) }),
    fade: (k) => ({ alpha: k * k, sx: 0.92 + 0.08 * k, sy: 0.92 + 0.08 * k }),
    drop: (k) => ({ drop: (1 - k) * (1 - k) * 2.2, sx: 1, sy: k > 0.85 ? 0.85 + (1 - k) : 1 }),
    fly: (k) => ({ offY: (1 - k) * (1 - k) * getS() * 3, offX: -(1 - k) * getS() * 1.2, alpha: Math.min(1, k * 2.5) }),
    portal: (k) => { const q = 0.1 + 0.9 * easeOutBack(k); return { sx: q * (1 + Math.sin(k * 18) * 0.06 * (1 - k)), sy: q, alpha: Math.min(1, k * 2) }; },
    assemble: (k) => ({ sx: 0.6 + 0.4 * k, sy: 0.6 + 0.4 * k, alpha: k < 0.3 ? k * 2 : Math.min(1, 0.6 + k) }),
    slide: (k) => ({ offX: (1 - k) * (1 - k) * getS() * 2, alpha: Math.min(1, k * 3) }),
  };
  return Object.fromEntries(Object.entries(SPAWN_FAMILY).map(([hint, f]) => [hint, fam[f]]));
}
/** Partículas de aparición 2.0 (una vez por unidad). */
export function spawnFx2_0(fx) {
  const out = {};
  for (const [hint, f] of Object.entries(SPAWN_FAMILY)) {
    const colors = SPAWN_COLORS[hint] || ['#ffffff', '#fff59d'];
    out[hint] = (x, y) => {
      if (f === 'rise') fx.burst(x, y, { count: 12, colors, speed: 2.4, life: 0.6, size: 0.18, shape: 'rect', up: 3, gravity: 8 });
      else if (f === 'drop') { fx.ring(x, y, { radius: 1.6, color: colors[0], life: 0.45, width: 0.14 }); fx.burst(x, y, { count: 12, colors, speed: 3, life: 0.55, size: 0.25, shape: 'smoke' }); }
      else if (f === 'portal') { fx.ring(x, y - 0.4, { radius: 1.1, color: colors[0], life: 0.5, width: 0.16, fill: 'rgba(124,77,255,0.15)' }); fx.burst(x, y - 0.5, { count: 12, colors, speed: 2, life: 0.6, size: 0.14, shape: 'circle' }); }
      else if (f === 'assemble') fx.burst(x, y - 0.6, { count: 14, colors, speed: 3, life: 0.7, size: 0.15, shape: 'star', glow: true });
      else if (f === 'fade') fx.burst(x, y - 0.5, { count: 8, colors, speed: 1, life: 0.8, size: 0.4, shape: 'smoke' });
      else if (f === 'fly') fx.burst(x, y - 1, { count: 10, colors, speed: 2, life: 0.6, size: 0.18, shape: 'rect' });
      else fx.burst(x, y - 0.5, { count: 12, colors, speed: 2.6, life: 0.55, size: 0.16, shape: hint === 'confettiPuff' || hint === 'danceIn' ? 'rect' : 'star' });
    };
  }
  return out;
}

// ------------------------------------------------------------------ Movimiento (anim.move)
// Ajustes del paso: bob (altura del rebote), tilt (balanceo), squash (estirar/aplastar al avanzar), alpha.
export const MOVE_STYLE_2_0 = {
  slimeSlide: { bob: 0.15, tilt: 0.3, squash: 0.09 },      // Caracol: se desliza sin saltitos, se estira al avanzar
  dirtMoundTrail: { bob: 0, tilt: 0, squash: 0 },          // bajo tierra (lo dibuja drawBurrowed)
  translucentFloat: { bob: 1.6, tilt: 0.4, squash: 0, alpha: 0.8 },   // Capitán Fantasma: flota
  heavyStride: { bob: 0.6, tilt: 1.5, squash: 0.05 },      // Coloso: pasos pesados y lentos
  wingGlide: { bob: 1.3, tilt: 0.2, squash: 0 },           // planea con las alas
  finUnderground: { bob: 0, tilt: 0, squash: 0 },          // Leviatán bajo el agua (aleta)
  ...ANYWHERE_MOVE_STYLE,
  ...ARENAS_ALTAS_MOVE_STYLE,
};

// ------------------------------------------------------------------ Ataques (anim.attack)
export const ATTACK_KIND_2_0 = {
  tongueLash: 'lunge', shellBonk: 'slam', doublePunch: 'slam', shellBump: 'slam', twinScimitarSlash: 'lunge', pickaxeSwing: 'slam', headButt: 'lunge',
  hammerThunder: 'slam', pointyPoke: 'lunge', crystalSwordSlash: 'lunge', maracaBonk: 'slam', lidChomp: 'slam', pawSwipe: 'lunge', starBladeStrike: 'lunge',
  spearThrust: 'lunge', fistPound: 'slam', lavaBite: 'lunge', hoofKick: 'lunge', tentacleTap: 'lunge', tentacleSlap: 'slam', tailSlam: 'slam', halberdSwing: 'lunge',
  cutlassSwing: 'lunge', wandBubble: 'shot', recoilBoom: 'shot', coconutDrop: 'shot', musicNoteShot: 'shot', boltBurst: 'shot', prismThrow: 'shot', shardWave: 'shot',
  fiddleNote: 'shot', tinyFlameSpit: 'shot', emberFlick: 'shot', flameBreathBolt: 'shot', boltLaunch: 'shot', orbShot: 'shot', starArrowLoose: 'shot', bowShot: 'shot', sandTimeBreath: 'shot',
  ...BUILDING_ATTACK_KIND,
  ...ANYWHERE_ATTACK_KIND,
  ...ARENAS_ALTAS_ATTACK_KIND,
};
export const ATTACK_COLORS_2_0 = {
  tongueLash: ['#f48fb1', '#ffffff'], wandBubble: ['#b3e5fc', '#e1bee7'], doublePunch: ['#7e57c2', '#b39ddb'], twinScimitarSlash: ['#ffe082', '#ffffff'],
  pickaxeSwing: ['#8d6e63', '#ffcc80'], recoilBoom: ['#ffcc80', '#bdbdbd'], coconutDrop: ['#8d6e63', '#a5d6a7'], musicNoteShot: ['#80deea', '#ffffff'],
  cutlassSwing: ['#e0f7fa', '#b2ebf2'], boltBurst: ['#fff59d', '#b3e5fc'], hammerThunder: ['#fff59d', '#b3e5fc'], crystalSwordSlash: ['#e1bee7', '#ffffff'],
  prismThrow: ['#ff8a80', '#ffd54f', '#80d8ff', '#b388ff'], shardWave: ['#e1bee7', '#ce93d8'], maracaBonk: ['#ffb74d', '#f48fb1'], fiddleNote: ['#ce93d8', '#ffffff'],
  tinyFlameSpit: ['#ffab40', '#ff7043'], emberFlick: ['#ffab40', '#fff59d'], flameBreathBolt: ['#ff7043', '#ffd54f'], pawSwipe: ['#18ffff', '#ea80fc'],
  starBladeStrike: ['#7c4dff', '#ea80fc'], boltLaunch: ['#ffd180', '#ffffff'], spearThrust: ['#ffd180', '#ffffff'], lavaBite: ['#ff7043', '#ffab40'],
  orbShot: ['#fff59d', '#b388ff'], starArrowLoose: ['#fff59d', '#ffffff'], tentacleTap: ['#80deea', '#ffffff'], tentacleSlap: ['#546e7a', '#90a4ae'],
  bowShot: ['#ffd54f', '#ffffff'], halberdSwing: ['#ffd54f', '#e0e0e0'], sandTimeBreath: ['#ffe082', '#b388ff'],
  ...BUILDING_ATTACK_COLORS,
  ...ANYWHERE_ATTACK_COLORS,
  ...ARENAS_ALTAS_ATTACK_COLORS,
};

// ------------------------------------------------------------------ Eventos del motor → efectos
// on(evt, fn) = suscripción del renderizador; fx = sistema de efectos del renderizador.
export function installFx2_0(on, fx, { reducedMotion = false } = {}) {
  const cap = (n) => Math.min(MAX_FX_PARTICLES, n);
  const B = (x, y, o) => fx.burst(x, y, { ...o, count: cap(o.count || 8) });
  on('hook', (e) => {
    const ufo = e.unit?.def?.anim?.pull === 'tractorBeam';   // 3.8 Platillo Curioso: rayo de luz en vez de lengua
    fx.beam(e.fromX, e.fromY - 0.5, e.toX, e.toY - 0.4, { kind: 'straight', color: ufo ? 'rgba(128,255,255,0.9)' : 'rgba(244,143,177,0.95)', life: 0.3, width: ufo ? 0.3 : 0.16 });
    B(e.toX, e.toY - 0.4, { count: 6, colors: ufo ? ['#18ffff', '#ffffff'] : ['#f48fb1', '#ffffff'], speed: 1.6, life: 0.35, size: 0.12, shape: ufo ? 'star' : 'circle' });
  });
  on('pulled', (e) => { const u = e.unit; if (u) B(u.x, u.y, { count: 6, colors: ['#c5e1a5', '#ffffff'], speed: 1.5, life: 0.4, size: 0.25, shape: 'smoke' }); });
  on('bubbleTrap', (e) => {
    fx.ring(e.x, e.y - 0.5, { radius: 0.9, color: '#b3e5fc', life: 0.4, width: 0.12, fill: 'rgba(179,229,252,0.2)' });
    B(e.x, e.y - 0.5, { count: 10, colors: ['#b3e5fc', '#e1bee7', '#ffffff'], speed: 1.8, life: 0.5, size: 0.14, shape: 'circle' });
  });
  on('bubblePop', (e) => { const u = e.unit; if (!u) return; fx.ring(u.x, u.y - 0.5, { radius: 0.8, color: '#e1f5fe', life: 0.25, width: 0.08 }); B(u.x, u.y - 0.5, { count: 8, colors: ['#81d4fa', '#e1f5fe'], speed: 2.4, life: 0.4, size: 0.1, shape: 'circle' }); });
  on('devour', (e) => {
    fx.beam(e.x, e.y - 0.4, e.toX, e.toY - 0.8, { kind: 'straight', color: 'rgba(126,87,194,0.9)', life: 0.35, width: 0.3 });
    B(e.x, e.y - 0.4, { count: 14, colors: ['#7e57c2', '#b39ddb', '#ffffff'], speed: 2.5, life: 0.5, size: 0.3, shape: 'smoke' });
    fx.text(e.toX, e.toY - 2.2, '¡Ñam!', { color: '#d1c4e9', size: 0.6, life: 1 });
  });
  on('devourMiss', (e) => fx.text(e.x, e.y - 2, '💨', { size: 0.7 }));
  on('grow', (e) => { fx.ring(e.x, e.y, { radius: 1.6, color: '#b39ddb', life: 0.5, width: 0.14 }); B(e.x, e.y - 0.8, { count: 10, colors: ['#7e57c2', '#d1c4e9'], speed: 2, life: 0.6, size: 0.16, shape: 'star' }); });
  on('armor', (e) => B(e.x, e.y - 0.5, { count: 5, colors: ['#ffe0b2', '#ffcc80', '#ffffff'], speed: 2, life: 0.3, size: 0.1, shape: 'star' }));
  on('flank', (e) => { B(e.x, e.y - 0.5, { count: 8, colors: ['#ffe082', '#ffffff'], speed: 3, life: 0.35, size: 0.14, shape: 'star' }); });
  on('burrow', (e) => B(e.x, e.y, { count: 12, colors: ['#8d6e63', '#a1887f', '#6d4c41'], speed: 2.4, life: 0.6, size: 0.2, shape: 'rect', up: 2.5, gravity: 8 }));
  on('emerge', (e) => {
    const water = e.kind === 'geyserBurst' || e.unit?.defId === 'leviatan_abismal';
    B(e.x, e.y, { count: 16, colors: water ? ['#80deea', '#e0f7fa', '#ffffff'] : ['#8d6e63', '#a1887f', '#d7ccc8'], speed: 3.5, life: 0.7, size: 0.24, shape: water ? 'circle' : 'rect', up: 5, gravity: 10 });
    if (e.revealed) fx.text(e.x, e.y - 1.8, '👀', { size: 0.7, life: 0.9 });
  });
  on('rockBurst', (e) => { fx.ring(e.x, e.y, { radius: e.radius || 1.8, color: '#a1887f', life: 0.45, width: 0.18, fill: 'rgba(161,136,127,0.2)' }); });
  on('geyser', (e) => {
    fx.beam(e.x, e.y, e.x, e.y - 4, { kind: 'straight', color: 'rgba(128,222,234,0.85)', life: 0.45, width: 0.7 });
    fx.ring(e.x, e.y, { radius: e.radius || 2.5, color: '#80deea', life: 0.5, width: 0.18, fill: 'rgba(128,222,234,0.18)' });
  });
  on('dive', (e) => B(e.x, e.y, { count: 10, colors: ['#80deea', '#ffffff'], speed: 2, life: 0.5, size: 0.16, shape: 'circle', up: 2, gravity: 8 }));
  on('revealed', (e) => { fx.ring(e.x, e.y, { radius: 1, color: '#ffe0b2', life: 0.5, width: 0.1 }); });
  on('ricochet', (e) => {
    for (const b of e.bounces || []) { fx.beam(b.fromX, b.fromY - 0.4, b.toX, b.toY - 0.4, { kind: 'straight', color: 'rgba(255,204,128,0.9)', life: 0.25, width: 0.1 }); B(b.toX, b.toY - 0.4, { count: 4, colors: ['#ffcc80', '#ffffff'], speed: 2, life: 0.3, size: 0.12, shape: 'circle' }); }
  });
  on('cleanse', (e) => {
    if (!(e.count > 0)) return;
    for (let i = 0; i < 2; i++) fx.ring(e.x, e.y - 0.3, { radius: (e.radius || 4) * (0.5 + i * 0.4), color: i ? '#ffffff' : '#80deea', life: 0.5 + i * 0.15, width: 0.1 });
    fx.text(e.x, e.y - 2, '🎵', { size: 0.7, life: 1 });
  });
  on('ghostFade', (e) => { B(e.x, e.y - 0.5, { count: 10, colors: ['#e0f7fa', '#b2ebf2', '#ffffff'], speed: 1.4, life: 0.9, size: 0.4, shape: 'smoke' }); });
  on('respawn', (e) => { fx.ring(e.x, e.y, { radius: 1.2, color: '#b2ebf2', life: 0.6, width: 0.12 }); B(e.x, e.y - 0.6, { count: 12, colors: ['#e0f7fa', '#ffffff'], speed: 1.8, life: 0.8, size: 0.3, shape: 'smoke' }); });
  on('leap', (e) => B(e.fromX, e.fromY, { count: 8, colors: ['#d7ccc8', '#bcaaa4'], speed: 1.8, life: 0.4, size: 0.24, shape: 'smoke' }));
  on('leapLand', (e) => { fx.ring(e.x, e.y, { radius: 0.9, color: '#d7ccc8', life: 0.35, width: 0.1 }); B(e.x, e.y, { count: 6, colors: ['#d7ccc8', '#ffffff'], speed: 2, life: 0.4, size: 0.2, shape: 'smoke' }); });
  on('bolt', (e) => { fx.beam(e.fromX, e.fromY, e.toX, e.toY - 0.4, { kind: 'lightning', color: '#fff59d', life: 0.22, width: 0.14 }); if (e.last) fx.ring(e.toX, e.toY, { radius: 0.9, color: '#fff59d', life: 0.3, width: 0.1 }); });
  on('stormDischarge', (e) => { fx.ring(e.x, e.y, { radius: 2.5, color: '#b3e5fc', life: 0.4, width: 0.14 }); fx.flash('#e1f5fe', 0.15, 0.15); });
  on('strike', (e) => {
    fx.beam(e.x + 0.3, e.y - 9, e.x, e.y - 0.3, { kind: 'lightning', color: '#fff59d', life: 0.25, width: 0.18 });
    fx.ring(e.x, e.y, { radius: 0.9, color: '#fff59d', life: 0.3, width: 0.12 });
    if (!e.hit) B(e.x, e.y, { count: 4, colors: ['#fff59d'], speed: 1.5, life: 0.3, size: 0.12, shape: 'star' });
  });
  on('stasis', (e) => { fx.ring(e.x, e.y - 0.4, { radius: 1, color: '#e1bee7', life: 0.45, width: 0.14 }); B(e.x, e.y - 0.6, { count: 12, colors: ['#e1bee7', '#ce93d8', '#ffffff'], speed: 2, life: 0.6, size: 0.15, shape: 'star', glow: true }); });
  on('stasisEnd', (e) => { const u = e.unit; if (u) B(u.x, u.y - 0.6, { count: 12, colors: ['#e1bee7', '#ffffff'], speed: 3, life: 0.5, size: 0.14, shape: 'rect' }); });
  on('splitShot', (e) => { const cols = ['#ff8a80', '#ffd54f', '#80d8ff', '#b388ff']; (e.targets || []).forEach((t, i) => fx.beam(e.x, e.y - 0.4, t.x, t.y - 0.4, { kind: 'straight', color: cols[i % cols.length], life: 0.2, width: 0.08 })); });
  on('shieldShatter', (e) => { fx.ring(e.x, e.y - 0.4, { radius: e.radius || 1.5, color: '#ce93d8', life: 0.4, width: 0.14, fill: 'rgba(206,147,216,0.2)' }); B(e.x, e.y - 0.6, { count: 8, colors: ['#e1bee7', '#ce93d8', '#ffffff'], speed: 4, life: 0.5, size: 0.18, shape: 'rect' }); });
  on('shieldBlessing', (e) => {
    fx.ring(e.x, e.y, { radius: e.radius || 3, color: '#ffd54f', life: 0.6, width: 0.16, fill: 'rgba(255,213,79,0.15)' });
    for (const u of (e.units || []).slice(0, 8)) fx.ring(u.x, u.y - 0.5, { radius: 0.8, color: '#fff59d', life: 0.5, width: 0.1 });
  });
  on('avenge', (e) => { fx.text(e.x, e.y - 1.6, '🎵'.repeat(Math.min(2, e.stacks || 1)), { size: 0.5, life: 0.9 }); B(e.x, e.y - 0.6, { count: 6, colors: ['#ffb74d', '#ffd54f'], speed: 1.6, life: 0.5, size: 0.14, shape: 'star' }); });
  on('convert', (e) => { fx.ring(e.x, e.y, { radius: 1, color: '#ce93d8', life: 0.5, width: 0.12 }); B(e.x, e.y - 0.5, { count: 10, colors: ['#ce93d8', '#ffb74d', '#ffffff'], speed: 2, life: 0.6, size: 0.14, shape: 'star', up: 2 }); });
  on('mimic', (e) => {
    fx.beam(e.fromX, e.fromY - 0.5, e.x, e.y - 0.6, { kind: 'straight', color: 'rgba(234,128,252,0.75)', life: 0.35, width: 0.12 });
    B(e.x, e.y - 0.6, { count: 14, colors: ['#ff8a80', '#ffd54f', '#80d8ff', '#b388ff', '#ffffff'], speed: 2.5, life: 0.7, size: 0.16, shape: 'star', glow: true });
  });
  on('mimicEnd', (e) => B(e.x, e.y - 0.6, { count: 8, colors: ['#e1bee7', '#ffffff'], speed: 1.4, life: 0.6, size: 0.3, shape: 'smoke' }));
  on('triageHeal', (e) => { fx.beam(e.fromX, e.fromY - 0.7, e.toX, e.toY - 0.5, { kind: 'straight', color: 'rgba(255,171,64,0.85)', life: 0.3, width: 0.12 }); B(e.toX, e.toY - 0.5, { count: 6, colors: ['#ffab40', '#69f0ae', '#fff59d'], speed: 1.2, life: 0.6, size: 0.12, shape: 'star', up: 1.5 }); });
  on('egg', (e) => { fx.ring(e.x, e.y, { radius: 1.1, color: '#ffd54f', life: 0.6, width: 0.14 }); B(e.x, e.y - 0.5, { count: 12, colors: ['#ffd54f', '#ff8a65', '#ffffff'], speed: 2, life: 0.7, size: 0.16, shape: 'star' }); });
  on('rebirth', (e) => {
    fx.ring(e.x, e.y, { radius: 2.2, color: '#ff7043', life: 0.6, width: 0.2, fill: 'rgba(255,112,67,0.2)' });
    B(e.x, e.y - 0.8, { count: 16, colors: ['#ff7043', '#ffd54f', '#fff59d'], speed: 4, life: 0.8, size: 0.22, shape: 'circle', up: 3 });
    fx.text(e.x, e.y - 2.4, '¡Renace!', { color: '#ffd54f', size: 0.7, life: 1.3 });
  });
  on('phoenixFlare', (e) => { for (let i = 0; i < 3; i++) fx.ring(e.x, e.y - 0.4, { radius: (e.radius || 3.5) * (0.4 + i * 0.3), color: i === 1 ? '#fff59d' : '#ff7043', life: 0.5 + i * 0.12, width: 0.16 }); B(e.x, e.y - 0.6, { count: 16, colors: ['#ff7043', '#ffab40', '#fff59d'], speed: 5, life: 0.6, size: 0.2, shape: 'circle' }); });
  on('flicker', (e) => B(e.x, e.y - 0.5, { count: 8, colors: ['#18ffff', '#ea80fc', '#ffffff'], speed: 1.8, life: 0.35, size: 0.12, shape: 'rect' }));
  on('voidHop', (e) => {
    for (const [px, py] of [[e.fromX, e.fromY], [e.toX, e.toY]]) fx.ring(px, py - 0.3, { radius: 0.8, color: '#7c4dff', life: 0.35, width: 0.16, fill: 'rgba(49,27,146,0.35)' });
    fx.beam(e.fromX, e.fromY - 0.5, e.toX, e.toY - 0.5, { kind: 'straight', color: 'rgba(124,77,255,0.6)', life: 0.15, width: 0.08 });
    B(e.toX, e.toY - 0.5, { count: 8, colors: ['#7c4dff', '#ea80fc'], speed: 2.5, life: 0.35, size: 0.12, shape: 'star' });
  });
  on('voidVanish', (e) => B(e.x, e.y - 0.5, { count: 10, colors: ['#311b92', '#7c4dff', '#b388ff'], speed: 1.2, life: 0.8, size: 0.35, shape: 'smoke' }));
  on('spellClone', (e) => {
    fx.ring(e.x, e.y, { radius: e.radius || 2.5, color: '#18ffff', life: 0.5, width: 0.14 });
    for (const p of (e.pairs || []).slice(0, 6)) { fx.beam(p.fromX, p.fromY - 0.5, p.toX, p.toY - 0.5, { kind: 'straight', color: 'rgba(24,255,255,0.7)', life: 0.3, width: 0.08 }); B(p.toX, p.toY - 0.5, { count: 6, colors: ['#18ffff', '#ea80fc', '#ffffff'], speed: 2, life: 0.45, size: 0.12, shape: 'rect' }); }
  });
  on('slam', (e) => { fx.ring(e.x, e.y, { radius: e.radius || 3, color: '#ffcc80', life: 0.55, width: 0.22, fill: 'rgba(255,204,128,0.18)' }); B(e.x, e.y, { count: 16, colors: ['#d7ccc8', '#ffffff', '#ffcc80'], speed: 5, life: 0.6, size: 0.3, shape: 'smoke' }); });
  on('hpCost', (e) => B(e.x, e.y - 0.6, { count: 10, colors: ['#ff7043', '#ffab40', '#5d4037'], speed: 1.2, life: 0.7, size: 0.16, shape: 'circle', gravity: 6 }));
  on('volley', (e) => { for (const l of e.lines || []) fx.beam(l.fromX, l.fromY - 0.6, l.toX, l.toY - 0.4, { kind: 'straight', color: 'rgba(255,245,157,0.9)', life: 0.3, width: 0.08 }); });
  on('mark', (e) => { fx.beam(e.fromX, e.fromY - 1, e.toX, e.toY - 0.8, { kind: 'straight', color: 'rgba(255,213,79,0.5)', life: 0.25, width: 0.05 }); B(e.toX, e.toY - 1.2, { count: 8, colors: ['#ffd54f', '#ffffff'], speed: 1.6, life: 0.5, size: 0.16, shape: 'star' }); });
  on('pulse', (e) => { if (e.hits > 0 || !reducedMotion) fx.ring(e.x, e.y - 0.3, { radius: e.radius || 1.5, color: '#80deea', life: 0.3, width: 0.1 }); });
  on('inkCloud', (e) => { B(e.x, e.y - 0.3, { count: 16, colors: ['#263238', '#37474f', '#546e7a'], speed: 2.2, life: 0.9, size: 0.55, shape: 'smoke' }); });
  // 3.3 cartas exclusivas del Camino Online: eco del Mago del Eco y furia del Dragón Duelista.
  on('echo', (e) => { fx.ring(e.x, e.y - 0.4, { radius: 0.8, color: '#80cbc4', life: 0.35, width: 0.1 }); fx.ring(e.x, e.y - 0.4, { radius: 1.2, color: '#b2dfdb', life: 0.5, width: 0.06 }); });
  on('crownFury', (e) => { fx.text(e.x, e.y - 2, '👑', { size: 0.7, life: 1 }); B(e.x, e.y - 0.8, { count: 10, colors: ['#e0e0e0', '#ffd54f', '#ffffff'], speed: 2, life: 0.6, size: 0.14, shape: 'star' }); });
  on('focusFire', (e) => { const t = e.target; if (t) B(t.x, t.y - 0.6, { count: 3, colors: ['#ffd54f'], speed: 1.2, life: 0.3, size: 0.1, shape: 'star' }); });
  on('parry', (e) => { fx.ring(e.x, e.y - 0.5, { radius: 0.9, color: '#ffffff', life: 0.25, width: 0.14 }); fx.text(e.x, e.y - 2, '¡Parada!', { color: '#ffd54f', size: 0.5, life: 0.8 }); });
  on('timeSlow', (e) => B(e.x, e.y - 0.5, { count: 4, colors: ['#ffe082', '#b388ff'], speed: 1, life: 0.5, size: 0.12, shape: 'circle' }));
  on('rewind', (e) => { for (let i = 0; i < 3; i++) fx.ring(e.x, e.y - 0.5, { radius: 0.6 + i * 0.5, color: i % 2 ? '#b388ff' : '#ffe082', life: 0.4 + i * 0.15, width: 0.1 }); fx.text(e.x, e.y - 2.2, '⏳', { size: 0.8, life: 1.1 }); });
  installFxBuildings(on, fx, { reducedMotion, cap });
  installFxAnywhere(on, fx, { reducedMotion, cap });
  installFxArenasAltas(on, fx, { reducedMotion, cap });   // 3.8: colorShift, combo, dice
  on('revive', (e) => { if (e.by?.defId === 'farolillo_almas') fx.beam(e.fromX ?? e.x, (e.fromY ?? e.y) - 1, e.x, e.y - 0.5, { kind: 'straight', color: 'rgba(255,204,128,0.7)', life: 0.4, width: 0.1 }); });
}

// ------------------------------------------------------------------ Telegrafías nuevas (dibujadas por el renderizador)
/** Devuelve true si la telegrafía es 2.0 y se ha dibujado. */
export function drawTelegraph2_0(ctx, t, X, Y, s, time, reducedMotion) {
  if (drawTelegraphBuildings(ctx, t, X, Y, s, time, reducedMotion)) return true;
  if (drawTelegraphAnywhere(ctx, t, X, Y, s, time, reducedMotion)) return true;
  if (t.kind !== 'stormCloud' && t.kind !== 'ghostReform' && t.kind !== 'slam') return false;
  const k = clamp01(t.t / (t.duration || 1));
  ctx.save();
  if (t.kind === 'stormCloud') {
    // Nubarrón: nube gris oscura sobre la zona + sombra.
    const r = (t.radius || 3) * s;
    ctx.fillStyle = 'rgba(38,50,56,0.18)'; ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r, r * 0.8, 0, 0, TAU); ctx.fill();
    const cy = Y(t.y) - s * 4;
    ctx.globalAlpha = 0.85 * (k < 0.9 ? 1 : (1 - k) * 10);
    ctx.fillStyle = '#546e7a';
    for (let i = 0; i < 5; i++) { const dx = (i - 2) * r * 0.35 + (reducedMotion ? 0 : Math.sin(time * 1.5 + i) * s * 0.1); ctx.beginPath(); ctx.arc(X(t.x) + dx, cy + (i % 2) * s * 0.3, r * (0.32 + (i % 2) * 0.06), 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#78909c';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(X(t.x) + (i - 1) * r * 0.4, cy - s * 0.35, r * 0.25, 0, TAU); ctx.fill(); }
  } else if (t.kind === 'ghostReform') {
    // Capitán Fantasma: niebla que se arremolina en el puente hasta que reaparece.
    const r = (t.radius || 1.2) * s * (0.6 + 0.4 * k);
    ctx.strokeStyle = `rgba(178,235,242,${0.4 + 0.4 * k})`; ctx.lineWidth = Math.max(2, s * 0.08); ctx.setLineDash([6, 6]); ctx.lineDashOffset = reducedMotion ? 0 : -time * 30;
    ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r, r * 0.6, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = `rgba(224,247,250,${0.15 + 0.2 * k})`; ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r, r * 0.6, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.4 + 0.5 * k; ctx.font = `${s * 0.9}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
    ctx.fillText('👻', X(t.x), Y(t.y) - s * (0.8 + (reducedMotion ? 0 : Math.sin(time * 3) * 0.1)));
  } else {
    // Coloso: sombra que crece donde va a caer.
    const r = (t.radius || 3) * s * (0.3 + 0.7 * k);
    ctx.fillStyle = `rgba(0,0,0,${0.12 + 0.18 * k})`; ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r, r * 0.7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,204,128,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), (t.radius || 3) * s, (t.radius || 3) * s * 0.7, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  return true;
}

// ------------------------------------------------------------------ Zonas 2.0 (charcos de baba, tinta, rectángulos)
/** Devuelve true si la zona es 2.0 y ya se ha dibujado. */
export function drawZone2_0(ctx, z, X, Y, s, time, reducedMotion, fx) {
  const k = clamp01(z.t / (z.duration || 1));
  const fade = 1 - k * 0.6;
  if (z.rect) {
    const col = z.effect === 'burn' ? [255, 112, 67] : z.effect === 'slow' ? [255, 224, 178] : [255, 255, 255];
    const x0 = X(z.x - z.rect.w / 2); const y0 = Y(z.y - z.rect.h / 2); const w = z.rect.w * s; const h = z.rect.h * s;
    ctx.save();
    ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.32 * fade})`; ctx.fillRect(x0, y0, w, h);
    if (z.effect === 'burn') {
      // Muro de llamas: lenguas de fuego a lo largo del muro.
      const n = Math.max(3, Math.round(z.rect.w / 0.7));
      for (let i = 0; i < n; i++) {
        const fx0 = x0 + (i + 0.5) * (w / n); const ph = reducedMotion ? 0 : Math.sin(time * 9 + i * 1.7);
        const fh = h * (1.2 + 0.35 * ph) * fade;
        const g = ctx.createLinearGradient(0, y0 + h, 0, y0 + h - fh);
        g.addColorStop(0, 'rgba(255,112,67,0.85)'); g.addColorStop(0.6, 'rgba(255,213,79,0.6)'); g.addColorStop(1, 'rgba(255,245,157,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(fx0 - w / n * 0.45, y0 + h); ctx.quadraticCurveTo(fx0, y0 + h - fh * 1.2, fx0 + w / n * 0.45, y0 + h); ctx.fill();
      }
      if (!reducedMotion && fx && Math.random() < 0.25) fx.burst(z.x + (Math.random() - 0.5) * z.rect.w, z.y, { count: 1, colors: ['#ffab40', '#fff59d'], speed: 0.4, life: 0.6, size: 0.12, shape: 'circle', up: 2.5, gravity: 0 });
    } else { ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},0.7)`; ctx.lineWidth = 2; ctx.strokeRect(x0, y0, w, h); }
    ctx.restore();
    return true;
  }
  // 3.3 Nube Multiplicadora: charco violeta con gotas «×» que caen (lluvia de la nube).
  if (z.cardId === 'nube_multiplicadora') {
    ctx.save();
    ctx.fillStyle = `rgba(149,117,205,${0.28 * fade})`;
    ctx.beginPath(); ctx.ellipse(X(z.x), Y(z.y), z.radius * s, z.radius * s * 0.6, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(209,196,233,${0.6 * fade})`; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = `rgba(237,231,246,${0.85 * fade})`;
    ctx.font = `bold ${Math.max(8, Math.round(s * 0.5))}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4; const rr = z.radius * (0.25 + ((i * 37) % 10) / 14);
      const fall = reducedMotion ? 0.5 : ((time * 0.9 + i * 0.37) % 1);
      ctx.globalAlpha = fade * (1 - fall * 0.6);
      ctx.fillText('×', X(z.x + Math.cos(a) * rr * 0.9), Y(z.y + Math.sin(a) * rr * 0.55) - s * (1.4 - fall * 1.2));
    }
    ctx.restore(); return true;
  }
  if (z.effect === 'slime') {
    ctx.save(); ctx.fillStyle = `rgba(174,213,129,${0.4 * fade})`;
    ctx.beginPath(); ctx.ellipse(X(z.x), Y(z.y), z.radius * s, z.radius * s * 0.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.25 * fade})`; ctx.beginPath(); ctx.ellipse(X(z.x) - z.radius * s * 0.3, Y(z.y) - z.radius * s * 0.15, z.radius * s * 0.25, z.radius * s * 0.12, 0, 0, TAU); ctx.fill();
    ctx.restore(); return true;
  }
  if (z.effect === 'ink') {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const a = i * 1.6 + (reducedMotion ? 0 : time * 0.5);
      ctx.fillStyle = `rgba(38,50,56,${0.28 * fade})`;
      ctx.beginPath(); ctx.arc(X(z.x + Math.cos(a) * z.radius * 0.35), Y(z.y + Math.sin(a) * z.radius * 0.25) - s * 0.4, z.radius * s * 0.6, 0, TAU); ctx.fill();
    }
    ctx.restore(); return true;
  }
  return false;
}

// ------------------------------------------------------------------ Unidades: transformaciones y superposiciones
/** Multiplicadores visuales de una unidad 2.0: { alpha, scale, hidden, lift }. now = state.time del motor. */
export function unitLook2_0(e, own, now, time, reducedMotion) {
  let alpha = 1; let scale = e.visualScale || 1; let lift = 0;
  if (e.burrowed) return { hidden: true, alpha: 0, scale, lift: 0 };
  if (e.phasing && !e.phaseSolid) alpha *= 0.6;
  if (e.flickerUntil && e.flickerUntil > now) alpha *= reducedMotion ? 0.45 : (Math.sin(time * 40 + e.id) > 0 ? 0.25 : 0.6);
  if (e.vanishUntil && e.vanishUntil > now) alpha *= own ? 0.3 : 0.12;
  if (e.statuses?.bubble) lift += 0.4;   // flota dentro de la burbuja
  if (e.leap) lift += Math.sin((e.leapK || 0) * Math.PI) * 1.4;
  if (e.isEgg && !reducedMotion) { const beat = Math.max(0, Math.sin(time * 7)) ** 6; scale *= 1 + beat * 0.07; }
  // Edificios 2.0: la bobina sube/baja de su trampilla; el reloj gira al darse la vuelta.
  let rot = 0;
  if (e.popPhase || e.pulseDur != null) { const b = buildingLook(e, now, reducedMotion); scale *= b.scale; alpha *= b.alpha; rot = b.rot; }
  // «A cualquier sitio»: brote que crece, erizos/tropas del portal que se despliegan y globo que se balancea.
  if (e.rooted || e.carrier || e.warped) { const a = anywhereLook(e, time, reducedMotion); scale *= a.scale; if (a.rot) rot = a.rot; }
  return { hidden: false, alpha, scale, lift, rot };
}

/** Bajo tierra: montículo que avanza (o la aleta del Leviatán). Solo el dueño ve una silueta muy tenue. */
export function drawBurrowed(ctx, e, x, y, s, time, reducedMotion, fx, own, teamColor) {
  const fin = e.def?.anim?.move === 'finUnderground' || e.defId === 'leviatan_abismal';
  const r = Math.max(0.5, e.radius || 0.5) * s;
  ctx.save();
  if (fin) {
    ctx.fillStyle = 'rgba(0,96,100,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.55, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#26677a'; const sway = reducedMotion ? 0 : Math.sin(time * 4 + e.id) * r * 0.1;
    ctx.beginPath(); ctx.moveTo(x - r * 0.5 + sway, y); ctx.quadraticCurveTo(x + sway, y - r * 1.6, x + r * 0.6 + sway, y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(224,247,250,0.8)'; ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.45, 0, 0, TAU); ctx.stroke();
  } else {
    const g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r * 1.3);
    g.addColorStop(0, '#a1887f'); g.addColorStop(1, 'rgba(109,76,65,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 0.75, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8d6e63'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.15, r * 0.8, r * 0.45, 0, Math.PI, TAU); ctx.fill();
  }
  ctx.strokeStyle = teamColor; ctx.globalAlpha = own ? 0.8 : 0.45; ctx.lineWidth = Math.max(1.5, s * 0.06);
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.2, r * 1.1, r * 0.4, 0, 0, TAU); ctx.stroke();
  ctx.restore();
  if (!reducedMotion && fx && e.moving && Math.random() < 0.35) fx.burst(e.x, e.y, { count: 1, colors: fin ? ['#80deea', '#ffffff'] : ['#8d6e63', '#a1887f'], speed: 0.8, life: 0.5, size: 0.14, shape: fin ? 'circle' : 'rect', up: 1.2, gravity: 6 });
}

const emojiAt = (ctx, str, x, y, px) => { ctx.font = `${px}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(str, x, y); };

/** Lo que va DEBAJO del sprite (anillos de gravedad, cono del faro, brillo del huevo). */
export function drawUnder2_0(ctx, e, x, y, s, time, reducedMotion, now) {
  if (e.guardAura || e.auraGuard) drawUnderArenasAltas(ctx, e, x, y, s, time, reducedMotion);   // 3.8 Generala Égida
  if (e.gravityR) {
    ctx.save(); ctx.strokeStyle = 'rgba(124,77,255,0.35)'; ctx.lineWidth = Math.max(1.5, s * 0.05);
    for (let i = 0; i < 3; i++) {
      const ph = reducedMotion ? i / 3 : ((time * 0.5 + i / 3) % 1);
      const r = e.gravityR * s * (1 - ph);
      ctx.globalAlpha = 0.2 + 0.5 * ph; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
  if (e.beamR && e.beamAngle != null) {
    ctx.save();
    const r = e.beamR * s; const a = e.beamAngle; const arc = e.beamArc || 0.8;
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(128,222,234,0.45)'); g.addColorStop(1, 'rgba(128,222,234,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, a - arc / 2, a + arc / 2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (e.isEgg) {
    const left = Math.max(0, (e.hatchAt || 0) - now); const k = 1 - left / Math.max(0.1, e.hatchTotal || 5);
    ctx.save(); ctx.globalAlpha = 0.35 + 0.3 * (reducedMotion ? 0.5 : Math.max(0, Math.sin(time * 7)));
    const g = ctx.createRadialGradient(x, y - s * 0.6, s * 0.1, x, y - s * 0.6, s * 1.4);
    g.addColorStop(0, 'rgba(255,213,79,0.9)'); g.addColorStop(1, 'rgba(255,112,67,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - s * 0.6, s * 1.4, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = Math.max(2, s * 0.09);
    ctx.beginPath(); ctx.arc(x, y + s * 0.2, s * 0.75, -Math.PI / 2, -Math.PI / 2 + clamp01(k) * TAU); ctx.stroke();
    ctx.restore();
  }
}

/** Superposiciones de estados/mecánicas 2.0 encima del sprite. cy = centro del sprite; topY = parte de arriba. */
export function drawOver2_0(ctx, e, x, cy, topY, footY, size, s, time, reducedMotion, now) {
  const st = e.statuses || {};
  const wob = (f, a) => (reducedMotion ? 0 : Math.sin(time * f + e.id) * a);
  if (e.colorPhase) drawOverArenasAltas(ctx, e, x, cy, topY, size, s, time, reducedMotion);   // 3.8 Alebrije Arcoíris
  if (st.bubble) {
    ctx.save();
    const r = size * 0.62;
    const g = ctx.createRadialGradient(x - r * 0.3, cy - r * 0.3, r * 0.1, x, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.45)'); g.addColorStop(0.7, 'rgba(179,229,252,0.18)'); g.addColorStop(1, 'rgba(225,190,231,0.45)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy + wob(2, s * 0.05), r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(225,245,254,0.9)'; ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.stroke();
    ctx.restore();
  }
  if (st.stasis) {
    ctx.save(); ctx.globalAlpha = 0.55 + wob(3, 0.1);
    ctx.fillStyle = 'rgba(206,147,216,0.45)'; ctx.strokeStyle = 'rgba(243,229,245,0.95)'; ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.beginPath(); const r = size * 0.55;
    for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * TAU / 6; const px = x + Math.cos(a) * r * 0.8; const py = cy + Math.sin(a) * r; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  if (st.vulnerable) {
    ctx.save(); ctx.translate(x, topY - s * 0.3 + wob(3, s * 0.05)); ctx.rotate(reducedMotion ? 0 : time * 3);
    ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = '#ff8f00'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.12 : s * 0.28; const a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  if (st.blind) {
    ctx.save(); ctx.fillStyle = 'rgba(38,50,56,0.75)';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x + (i - 1) * size * 0.18, topY + size * 0.18 + wob(4 + i, s * 0.03), size * 0.12, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  if (e.shield > 0 && e.shieldShatter) {
    ctx.save(); ctx.strokeStyle = 'rgba(206,147,216,0.85)'; ctx.lineWidth = Math.max(1.5, s * 0.05);
    const r = size * 0.6; ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + (reducedMotion ? 0 : time * 0.5); const px = x + Math.cos(a) * r; const py = cy + Math.sin(a) * r; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.closePath(); ctx.stroke(); ctx.restore();
  }
  if (e.mimicOf) {
    // Copia: brillo arcoíris y el emoji de lo copiado en una burbujita.
    ctx.save(); ctx.globalAlpha = 0.3 + wob(5, 0.12);
    const hue = reducedMotion ? 280 : (time * 120 + e.id * 40) % 360;
    ctx.strokeStyle = `hsl(${hue},90%,70%)`; ctx.lineWidth = Math.max(2, s * 0.07); ctx.beginPath(); ctx.arc(x, cy, size * 0.52, 0, TAU); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(x + size * 0.4, topY + s * 0.05, s * 0.3, 0, TAU); ctx.fill();
    emojiAt(ctx, e.mimicOf.emoji || '❓', x + size * 0.4, topY + s * 0.05, s * 0.36); ctx.restore();
  }
  if (e.avengeStacks > 0) emojiAt(ctx, '🎵'.repeat(Math.min(2, e.avengeStacks)), x, topY - s * 0.2 + wob(5, s * 0.06), s * 0.32);
  if (e.inFormation) emojiAt(ctx, '🛡️', x - size * 0.36, topY + s * 0.15, s * 0.3);
  if (e.charges > 0) {
    ctx.save(); ctx.fillStyle = '#fff59d'; ctx.strokeStyle = '#f9a825'; ctx.lineWidth = 1.2;
    for (let i = 0; i < e.charges; i++) { ctx.beginPath(); ctx.arc(x + (i - (e.charges - 1) / 2) * s * 0.3, topY - s * 0.15, s * 0.1, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  if (e.stormCharge > 0.05) {
    ctx.save(); ctx.globalAlpha = 0.25 + 0.4 * e.stormCharge + wob(9, 0.08);
    const g = ctx.createRadialGradient(x, cy, size * 0.1, x, cy, size * 0.7);
    g.addColorStop(0, 'rgba(179,229,252,0.8)'); g.addColorStop(1, 'rgba(179,229,252,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, size * 0.7, 0, TAU); ctx.fill(); ctx.restore();
  }
  if (e.timeSlow && e.timeSlow.until > now && st.slow) emojiAt(ctx, '⏳', x + size * 0.34, topY + s * 0.05, s * 0.3);
  if (e.growStacks > 0 && !reducedMotion) {
    ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#7e57c2'; ctx.beginPath(); ctx.ellipse(x, footY, size * 0.45, size * 0.15, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
}

// ------------------------------------------------------------------ Vista previa: despliegue «en cualquier sitio»
export function drawAnywherePreview(ctx, X, Y, s, kingKeepout = 3) {
  ctx.save();
  ctx.fillStyle = 'rgba(105,240,174,0.10)'; ctx.fillRect(X(0.5), Y(0.5), (FIELD_W - 1) * s, (FIELD_H - 1) * s);
  ctx.fillStyle = 'rgba(255,50,50,0.25)'; ctx.fillRect(X(0), Y(RIVER_TOP + 0.2), FIELD_W * s, (RIVER_BOTTOM - RIVER_TOP - 0.4) * s);
  const k = TOWER_POS[1].king;
  ctx.beginPath(); ctx.arc(X(k.x), Y(k.y), kingKeepout * s, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
}

// ------------------------------------------------------------------ Ambiente animado de las 12 arenas 2.0
const DECOR_SPOTS = [[0.45, 3.2], [17.55, 5.6], [0.5, 9.4], [17.5, 11.8], [0.45, 20.6], [17.55, 22.4], [0.5, 26.8], [17.5, 29.4]];

/** Capa de ambiente: { has, update(dt), drawBack(ctx, X, Y, s), drawFront(ctx, X, Y, s, W, H) }. */
export function createAmbientLayer({ ambience, decor = [], reducedMotion = false, seed = 7 } = {}) {
  const cfg = AMBIENCES_2_0[ambience] || null;
  let k = seed >>> 0 || 7;
  const rnd = () => { k = (k * 16807) % 2147483647; return (k - 1) / 2147483646; };
  const parts = [];
  const P = cfg?.particles || null;
  const want = P ? Math.min(MAX_AMBIENT_PARTICLES, Math.round((P.count || 12) * (reducedMotion ? 0.3 : 1))) : 0;
  const newPart = (spawnAnywhere) => {
    const kind = P.kind;
    const p = { x: rnd() * FIELD_W, y: spawnAnywhere ? rnd() * FIELD_H : (P.drift < 0 ? FIELD_H + 0.5 : -0.5), t: rnd() * 10, life: 4 + rnd() * 6, size: 0.06 + rnd() * 0.1, ph: rnd() * TAU, kind };
    if (kind === 'rain') { p.vy = 9 + rnd() * 4; p.vx = -1; p.life = 1 + rnd(); }
    else if (kind === 'confetti') { p.vy = 0.8 + rnd() * 0.8; p.vx = (rnd() - 0.5) * 0.6; p.hue = Math.floor(rnd() * 6); }
    else if (kind === 'sand') { p.vx = 2 + rnd() * 2; p.vy = 0.2 * (rnd() - 0.5); if (!spawnAnywhere) { p.x = -0.5; p.y = rnd() * FIELD_H; } }
    else { p.vy = (P.drift || 0) * (0.6 + rnd() * 0.8); p.vx = (rnd() - 0.5) * 0.3; }
    return p;
  };
  for (let i = 0; i < want; i++) parts.push(newPart(true));
  // Decoración animada: solo los ids con animación (las otras ya están pintadas en el campo).
  const animDecor = decor.map((d) => DECOR_2_0[d]).filter((d) => d && d.anim !== 'none');
  const decorItems = animDecor.length ? DECOR_SPOTS.map(([x, y], i) => ({ x, y, d: animDecor[i % animDecor.length], ph: i * 1.3 })) : [];
  const flashEvery = !reducedMotion && cfg?.flashEvery ? cfg.flashEvery : null;
  const glitchEvery = !reducedMotion && cfg?.glitchEvery ? cfg.glitchEvery : null;
  let nextFlash = flashEvery ? flashEvery[0] + rnd() * (flashEvery[1] - flashEvery[0]) : Infinity;
  let nextGlitch = glitchEvery ? glitchEvery[0] + rnd() * (glitchEvery[1] - glitchEvery[0]) : Infinity;
  let flashT = 0; let glitchT = 0; let time = 0;
  const layer = {
    has: !!cfg,
    get particleCount() { return parts.length; },
    update(dt) {
      if (!cfg) return;
      time += dt;
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.t += dt;
        p.x += (p.vx || 0) * dt + (reducedMotion ? 0 : Math.sin(p.t * 1.3 + p.ph) * 0.1 * dt);
        p.y += (p.vy || 0) * dt;
        if (p.y < -1 || p.y > FIELD_H + 1 || p.x < -1 || p.x > FIELD_W + 1 || (p.kind === 'rain' && p.t > p.life)) parts[i] = newPart(false);
      }
      while (parts.length > MAX_AMBIENT_PARTICLES) parts.pop();
      if (time >= nextFlash) { flashT = 0.35; nextFlash = time + flashEvery[0] + rnd() * (flashEvery[1] - flashEvery[0]); }
      if (time >= nextGlitch) { glitchT = 0.25; nextGlitch = time + glitchEvery[0] + rnd() * (glitchEvery[1] - glitchEvery[0]); }
      flashT = Math.max(0, flashT - dt); glitchT = Math.max(0, glitchT - dt);
    },
    // Detrás de las unidades: cáusticas, calima y decoración animada.
    drawBack(ctx, X, Y, s) {
      if (!cfg) return;
      ctx.save();
      if (cfg.caustics) {
        ctx.globalAlpha = 0.12; ctx.strokeStyle = '#e0f7fa'; ctx.lineWidth = Math.max(1, s * 0.06);
        for (let i = 0; i < 7; i++) {
          const yy = 2 + i * 4.3 + (reducedMotion ? 0 : Math.sin(time * 0.6 + i) * 0.4);
          ctx.beginPath();
          for (let x = 0; x <= FIELD_W; x += 1) { const py = yy + Math.sin(x * 0.9 + time * (reducedMotion ? 0 : 1.2) + i) * 0.35; if (x) ctx.lineTo(X(x), Y(py)); else ctx.moveTo(X(x), Y(py)); }
          ctx.stroke();
        }
      }
      if (cfg.heatHaze && !reducedMotion) {
        ctx.globalAlpha = 0.07 + Math.sin(time * 2) * 0.03; ctx.fillStyle = '#fff3e0';
        for (let i = 0; i < 4; i++) ctx.fillRect(X(0), Y(3 + i * 8 + Math.sin(time + i) * 0.5), FIELD_W * s, s * 0.35);
      }
      ctx.restore();
      for (const it of decorItems) {
        const a = it.d.anim; const t = time + it.ph;
        let dx = 0; let dy = 0; let rot = 0; let sc = 1; let alpha = 0.92;
        if (!reducedMotion) {
          if (a === 'hop') dy = -Math.abs(Math.sin(t * 2.2)) * 0.35;
          else if (a === 'rise') { dy = -((t * 0.5) % 1) * 0.8; alpha = 0.9 - ((t * 0.5) % 1) * 0.6; }
          else if (a === 'sway') rot = Math.sin(t * 1.5) * 0.15;
          else if (a === 'spin') rot = t * 1.5;
          else if (a === 'bob') dy = Math.sin(t * 1.8) * 0.12;
          else if (a === 'flicker') alpha = 0.55 + 0.4 * Math.abs(Math.sin(t * 5.3) * Math.sin(t * 2.1));
          else if (a === 'twinkle') sc = 0.9 + 0.15 * Math.sin(t * 3);
          else if (a === 'pulse') sc = 0.92 + 0.1 * Math.sin(t * 2.4);
          else if (a === 'fall') { dy = ((t * 0.4) % 1) * 0.9 - 0.45; rot = Math.sin(t * 3) * 0.3; }
          else if (a === 'swim') { dx = Math.sin(t * 0.8) * 0.15; dy = Math.sin(t * 1.6) * 0.06; }
          else if (a === 'drift') { dx = Math.sin(t * 0.5) * 0.18; dy = Math.cos(t * 0.7) * 0.1; }
        }
        ctx.save(); ctx.globalAlpha = alpha; ctx.translate(X(it.x + dx), Y(it.y + dy)); if (rot) ctx.rotate(rot); ctx.scale(sc, sc);
        emojiAt(ctx, it.d.emoji, 0, 0, s * 0.6); ctx.restore();
      }
    },
    // Delante: partículas, niebla, rayos de luz, relámpagos y glitch.
    drawFront(ctx, X, Y, s, W, H) {
      if (!cfg) return;
      ctx.save();
      if (cfg.godRays) {
        for (let i = 0; i < 3; i++) {
          const x0 = 3 + i * 6 + (reducedMotion ? 0 : Math.sin(time * 0.3 + i) * 0.8);
          ctx.globalAlpha = 0.07 + (reducedMotion ? 0 : Math.sin(time * 0.7 + i * 2) * 0.03);
          const g = ctx.createLinearGradient(X(x0), Y(0), X(x0 + 3), Y(FIELD_H));
          g.addColorStop(0, '#fff59d'); g.addColorStop(1, 'rgba(255,245,157,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(X(x0), Y(0)); ctx.lineTo(X(x0 + 1.6), Y(0)); ctx.lineTo(X(x0 + 5), Y(FIELD_H)); ctx.lineTo(X(x0 + 2.4), Y(FIELD_H)); ctx.closePath(); ctx.fill();
        }
      }
      const col = P?.color || '#ffffff';
      for (const p of parts) {
        const tw = 0.5 + 0.5 * Math.sin(p.t * 3 + p.ph);
        ctx.globalAlpha = p.kind === 'fireflies' || p.kind === 'glints' || p.kind === 'lightMotes' ? 0.35 + 0.6 * tw : 0.7;
        ctx.fillStyle = col; ctx.strokeStyle = col;
        const px = X(p.x); const py = Y(p.y); const r = p.size * s;
        if (p.kind === 'rain') { ctx.lineWidth = Math.max(1, s * 0.03); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - s * 0.08, py + s * 0.45); ctx.stroke(); }
        else if (p.kind === 'confetti') { ctx.fillStyle = ['#ffd54f', '#ff8a80', '#80d8ff', '#b9f6ca', '#ea80fc', '#ffffff'][p.hue]; ctx.save(); ctx.translate(px, py); ctx.rotate(p.t * 3 + p.ph); ctx.fillRect(-r, -r * 0.5, r * 2, r); ctx.restore(); }
        else if (p.kind === 'pixels') { ctx.fillRect(px, py, r * 1.4, r * 1.4); }
        else if (p.kind === 'petals') { ctx.save(); ctx.translate(px, py); ctx.rotate(p.t + p.ph); ctx.beginPath(); ctx.ellipse(0, 0, r * 1.6, r * 0.8, 0, 0, TAU); ctx.fill(); ctx.restore(); }
        else if (p.kind === 'bubbles') { ctx.lineWidth = Math.max(1, s * 0.03); ctx.beginPath(); ctx.arc(px, py, r * 1.3, 0, TAU); ctx.stroke(); }
        else if (p.kind === 'sand' || p.kind === 'seaSpray') { ctx.beginPath(); ctx.arc(px, py, r * 0.7, 0, TAU); ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill(); }
      }
      if (cfg.fog) {
        ctx.globalAlpha = cfg.fog.alpha ?? 0.1; ctx.fillStyle = cfg.fog.color || '#ffffff';
        for (let i = 0; i < 3; i++) {
          const yy = 6 + i * 10 + (reducedMotion ? 0 : Math.sin(time * 0.25 + i) * 1.2);
          const xx = (reducedMotion ? 9 : 9 + Math.sin(time * 0.15 + i * 2) * 4);
          ctx.beginPath(); ctx.ellipse(X(xx), Y(yy), s * 9, s * 2.2, 0, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();
      if (flashT > 0) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = Math.min(0.28, flashT); ctx.fillStyle = '#e1f5fe'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); }
      if (glitchT > 0) {
        ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#18ffff';
        for (let i = 0; i < 4; i++) ctx.fillRect(X(0), Y(rnd() * FIELD_H), FIELD_W * s, s * (0.15 + rnd() * 0.3));
        ctx.fillStyle = '#ea80fc'; ctx.fillRect(X(0), Y(rnd() * FIELD_H), FIELD_W * s, s * 0.2);
        ctx.restore();
      }
      void W; void H;
    },
  };
  return layer;
}
