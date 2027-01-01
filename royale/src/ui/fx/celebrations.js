// Celebraciones (cosméticos `celebration`): escenas con sprites alrededor del avatar ganador en la pantalla de resultados.
// El avatar se dibuja dentro del propio lienzo (el del DOM se oculta mientras dura) para que los personajes puedan pasar
// por delante y por detrás. playCelebration(host, defOrId, opts) → controlador de runFx ({ done, skip, stop }).
import { runFx, fxSrc, readyImg, loadImg, drawSprite, drawText, ease, phase, lerp, clamp } from './fxCore.js';
import { fireworksStep } from './victoryEffects.js';

const CE = 'assets/cosmetics/celebrations/';
const VE = 'assets/cosmetics/victory_effects/';
const CONFETTI = ['#ff5252', '#ffd740', '#40c4ff', '#69f0ae', '#e040fb', '#ff80ab'];

function every(api, key, interval, from, to, fn) {
  const st = api.state; const n = st[key] || 0;
  const due = api.t < from ? 0 : Math.floor((Math.min(api.t, to) - from) / interval) + 1;
  for (let i = n; i < due; i++) fn(i);
  st[key] = Math.max(n, due);
}
function rate(api, key, perSec, from, to, fn) {
  if (api.t < from || api.t > to) return;
  const st = api.state; st[key] = (st[key] || 0) + perSec * api.dt * api.k;
  const c = Math.floor(st[key]); if (c > 0) { st[key] -= c; fn(c); }
}

// ---------------------------------------------------------------- Avatar y escena
/** Centro y tamaño del avatar en el lienzo; `S` = unidad de escena (los sprites se miden en S). */
function scene(api) {
  const o = api.opts;
  const cx = o.center?.x ?? api.w / 2; const cy = o.center?.y ?? api.h * 0.42;
  const A = o.avatarSize || Math.min(api.w, api.h) * 0.3;
  const S = clamp(Math.max(A * 1.2, Math.min(api.w, api.h) * 0.3), 60, 260);
  return { cx, cy, A, S };
}
/** Dibuja el avatar redondo (imagen o emoji) con aro dorado. dy/scale para saltos y rebotes. */
function drawAvatar(api, { dx = 0, dy = 0, scale = 1, sx = 1, sy = 1, rot = 0, alpha = 1 } = {}) {
  const { g, t } = api;
  const { cx, cy, A } = scene(api);
  // Crece un poco al empezar y vuelve a su tamaño al final (el avatar del DOM reaparece sin salto).
  const env = Math.min(phase(t, 0, 400), 1 - phase(t, api.dur - 450, api.dur));
  const R = (A / 2) * scale * (1 + 0.22 * ease.outCubic(env));
  const o = api.opts.avatar || {};
  g.save();
  g.globalAlpha *= alpha;
  g.translate(cx + dx, cy + dy); if (rot) g.rotate(rot); g.scale(sx, sy);
  const ring = g.createLinearGradient(-R, -R, R, R); ring.addColorStop(0, '#ffffff'); ring.addColorStop(1, '#ffd640');
  g.shadowColor = 'rgba(255,214,64,.7)'; g.shadowBlur = 18;
  g.fillStyle = ring; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
  g.shadowBlur = 0;
  const r = R * 0.91;
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.closePath(); g.save(); g.clip();
  g.fillStyle = o.color || '#3a8dff'; g.fillRect(-r, -r, r * 2, r * 2);
  const img = readyImg(o.src);
  if (img) g.drawImage(img, -r, -r, r * 2, r * 2);
  else { g.font = `${Math.round(r * 1.1)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(o.emoji || '🧒', 0, r * 0.06); }
  g.restore();
  g.restore();
}
const confettiBurst = (api, x, y, n = 14, up = 1) => {
  const { u, rnd, ps } = api;
  for (let i = 0; i < api.n(n); i++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2;
    const sp = (160 + rnd() * 160) * u * up;
    ps.add({ fx: 'fx_confetti', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: 420 * u, drag: 0.6, vr: (rnd() - 0.5) * 10, life: 1.4, size: (18 + rnd() * 10) * u, hue: Math.round(rnd() * 300), flipX: 7 });
  }
};
/** Notas musicales flotando (♪ ♫ dibujadas en canvas). */
function notes(api, x, y, n = 1) {
  const { u, rnd, ps } = api;
  for (let i = 0; i < n; i++) ps.add({ custom: true, note: rnd() < 0.5 ? '♪' : '♫', x: x + (rnd() - 0.5) * 30 * u, y, vy: -(50 + rnd() * 40) * u, vx: (rnd() - 0.5) * 30 * u, life: 1.6, size: (22 + rnd() * 10) * u, color: CONFETTI[Math.floor(rnd() * CONFETTI.length)] });
}
function drawNotes(api) {
  const { g } = api;
  for (const p of api.ps.list) {
    if (!p.note) continue;
    const k = p.t / p.life; const a = k < 0.15 ? k / 0.15 : k > 0.7 ? (1 - k) / 0.3 : 1;
    drawText(g, p.note, p.x + Math.sin(p.t * 4 + p.phase) * 8, p.y, { size: p.size, color: p.color, stroke: '#1b1f4b', alpha: a, font: 'sans-serif' });
  }
}

/**
 * Ritmo de 2 poses: alterna _a/_b cada `beatMs` entre from y to; en la pose B hay un saltito (hop 0..1).
 * flipped: true solo en el frame en que cambia la pose; landed: cuando vuelve a la A (aterriza). Para lanzar partículas una vez.
 */
function posePhase(api, key, from, to, beatMs = 250) {
  const t = api.t;
  if (t < from || t >= to) return { pose: 'a', hop: 0, k: 0, landed: false, flipped: false };
  const j = (t - from) / beatMs; const bi = Math.floor(j); const k = j - bi;
  const pose = bi % 2 ? 'b' : 'a';
  const sk = `pp_${key}`; const prev = api.state[sk]; api.state[sk] = bi;
  const flipped = prev !== undefined && prev !== bi;
  return { pose, k, hop: pose === 'b' ? Math.sin(k * Math.PI) : 0, flipped, landed: flipped && pose === 'a' };
}
/** Dibuja la pose _a/_b de una celebración clásica con personaje (pies en la línea del suelo). El emoji, solo si la imagen falla. */
function drawActor(api, id, pose, x, y, h, { alpha = 1, rot = 0, flipX = false, emoji = '🙌' } = {}) {
  const src = `${CE}celebration_${id}_${pose}.webp`;
  drawSprite(api.g, src, x, y, { h, anchorY: 1, alpha, rot, flipX, emoji: loadImg(src)?.fail ? emoji : null });
}

// ---------------------------------------------------------------- Módulos
const MODULES = {
  rey_torre: {
    sprites: [`${CE}celebration_rey_torre_a.webp`, `${CE}celebration_rey_torre_b.webp`], uses: ['fx_confetti'], icon: { src: `${CE}celebration_rey_torre_b.webp`, emoji: '🤴' },
    frame(api) {
      const { g, t } = api; const { cx, cy, S } = scene(api);
      const towerSrc = api.opts.kingTower || 'assets/towers/tower_aprendices_king.webp';
      const tx = cx + S * 0.95; const ty = cy + S * 0.55; const th = S * 1.7;
      const tIn = ease.outCubic(phase(t, 0, 500));
      drawSprite(g, towerSrc, tx, ty + (1 - tIn) * S * 0.4, { h: th, anchorY: 1, alpha: tIn, emoji: '🏰' });
      // Puerta: franja oscura que se ensancha (300 ms).
      const door = phase(t, 400, 700);
      if (door > 0 && t < 1500) { g.save(); g.globalAlpha = tIn * (1 - phase(t, 1200, 1500)); g.fillStyle = '#2a1a10'; const dw = S * 0.28 * door; g.beginPath(); g.ellipse(tx, ty - S * 0.18, dw / 2, S * 0.2, 0, Math.PI, 0); g.rect(tx - dw / 2, ty - S * 0.18, dw, S * 0.16); g.fill(); g.restore(); }
      drawAvatar(api);
      // El rey sale caminando (escala 0,6 → 1) y salta 4 veces alternando poses.
      if (t < 700) return;
      const walk = ease.outCubic(phase(t, 700, 1400));
      const kx = lerp(tx, cx - S * 0.95, walk); const baseY = cy + S * 0.62;
      let sy = 1; let sx = 1; let jy = 0; let pose = 'a';
      if (t >= 1400 && t < 3200) {
        const j = (t - 1400) / 450; const jk = j % 1; const ji = Math.floor(j);
        pose = ji % 2 ? 'b' : 'a';
        jy = -Math.sin(jk * Math.PI) * S * 0.35;
        if (jk < 0.15) { sy = 0.9; sx = 1.1; } else if (jk < 0.6) { sy = 1.1; sx = 0.92; }
        if (api.state.jump !== ji) { api.state.jump = ji; confettiBurst(api, kx, baseY - S * 0.9, 12); api.play('tap', { max: 2 }); }
      } else if (t >= 3200) pose = 'b';
      const wave = t >= 3200 ? Math.sin((t - 3200) / 120) * 0.06 : Math.sin(t / 90) * 0.03 * (t < 1400 ? 1 : 0);
      drawSprite(g, `${CE}celebration_rey_torre_${pose}.webp`, kx, baseY + jy, { h: S * 1.1 * lerp(0.6, 1, walk), anchorY: 1, sx, sy, rot: wave, emoji: '🤴' });
    },
  },

  duendes_bailan: {
    sprites: [`${CE}celebration_duende_baile_a.webp`, `${CE}celebration_duende_baile_b.webp`], uses: ['fx_confetti'], icon: { src: `${CE}celebration_duende_baile_a.webp`, emoji: '🕺' },
    frame(api) {
      const { g, w, t } = api; const { cx, cy, S } = scene(api);
      drawAvatar(api);
      const n = 5; const hues = [-15, 8, 0, -8, 15]; const scales = [0.55, 0.65, 0.7, 0.65, 0.55];
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (0.92 - (i / (n - 1)) * 0.84);   // de izquierda a derecha por debajo del avatar
        const fx = cx + Math.cos(a) * S * 1.45; const fy = cy + S * 0.25 + Math.sin(a) * S * 0.55 + S * 0.35;
        const fromLeft = i < n / 2;
        const enter = ease.outCubic(phase(t, i * 120, 900 + i * 120));
        const x = lerp(fromLeft ? -S : w + S, fx, enter);
        const beat = Math.floor(t / 250);
        const jumpK = t > 900 ? ((t % 1000) < 250 ? Math.sin(((t % 1000) / 250) * Math.PI) : 0) : 0;
        const pose = (beat + i) % 2 ? 'b' : 'a';
        drawSprite(g, `${CE}celebration_duende_baile_${pose}.webp`, x, fy - jumpK * S * 0.3, { h: S * 1.2 * scales[i], anchorY: 1, hue: hues[i], rot: Math.sin(t / 125 + i) * 0.08, emoji: '🕺' });
        if (t > 900) rate(api, `n${i}`, 0.9, 900, 3600, () => notes(api, x, fy - S * 0.8 * scales[i]));
      }
      if (t >= 3700 && !api.state.conf) { api.state.conf = 1; for (let i = 0; i < 4; i++) confettiBurst(api, cx + (i - 1.5) * S * 0.8, cy - S * 0.2, 12, 1.3); api.play('reveal'); }
    },
    post: drawNotes,
  },

  dragon_triunfal: {
    sprites: [`${CE}celebration_dragon_bandera.webp`], uses: ['fx_ember'], icon: { src: `${CE}celebration_dragon_bandera.webp`, emoji: '🐉' },
    frame(api) {
      const { g, w, h, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      const rx = Math.min(w * 0.35, S * 2.4); const ry = Math.min(h * 0.175, S * 0.7);
      const th = Math.PI + (t / 3400) * Math.PI * 2;   // empieza a la izquierda
      const x = cx + Math.cos(th) * rx; const y = cy - S * 0.15 + Math.sin(th) * ry;
      const depth = (Math.sin(th) + 1) / 2;          // 1 = delante (abajo)
      const sc = lerp(0.7, 1.1, depth);
      const dirRight = -Math.sin(th) >= 0;          // derivada de cos → sentido horizontal
      const enter = phase(t, 0, 350);
      const draw = () => {
        drawSprite(g, `${CE}celebration_dragon_bandera.webp`, x, y, { w: S * 2.1 * sc, flipX: !dirRight, alpha: enter, emoji: '🐉' });
        const name = String(api.opts.playerName || '¡Victoria!').slice(0, 16);
        drawText(g, name, x - (dirRight ? 1 : -1) * S * 0.12 * sc, y + S * 0.48 * sc, { size: S * 0.17 * sc, color: '#fff8e1', stroke: '#7f0000', alpha: enter, maxWidth: S * 0.9 * sc });
      };
      if (depth < 0.5) draw();
      drawAvatar(api);
      if (depth >= 0.5) draw();
      rate(api, 'emb', 24, 0, 3800, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_ember', x: x - (dirRight ? 1 : -1) * S * 0.8 * sc, y: y + (rnd() - 0.5) * 10 * u, vy: -20 * u, life: 0.8, size: (14 + rnd() * 8) * u * sc, grow: 0.3, additive: true }); });
    },
  },

  lluvia_oro: {
    sprites: [`${CE}celebration_montana_oro.webp`], uses: ['fx_coin', 'fx_sparkle'], icon: { src: `${CE}celebration_montana_oro.webp`, emoji: '💰' },
    frame(api) {
      const { g, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      const grow = ease.outCubic(phase(t, 300, 2600));
      const mW = S * 2.6; const mH = mW * 0.75; const bottom = cy + S * 1.05;
      // Montón de oro (escala Y 0 → 1 desde abajo).
      if (grow > 0) drawSprite(g, `${CE}celebration_montana_oro.webp`, cx, bottom, { w: mW, h: mH * grow, anchorY: 1, emoji: '💰' });
      // El avatar sube «encima» del montón y rebota al final.
      const lift = Math.min(mH * 0.45, Math.max(0, cy - scene(api).A * 0.7)) * grow;   // nunca se sale por arriba
      const bounce = t > 2600 ? -Math.abs(Math.sin(phase(t, 2600, 3300) * Math.PI * 2)) * S * 0.12 * (1 - phase(t, 2600, 3300)) : 0;
      drawAvatar(api, { dy: -lift + bounce });
      rate(api, 'coin', 50, 0, 2400, (c) => {
        for (let i = 0; i < c; i++) ps.add({ fx: 'fx_coin', x: cx + (rnd() - 0.5) * mW * 0.9, y: cy - S * 2, vy: (80 + rnd() * 100) * u, ay: 700 * u, life: 1.4, size: (18 + rnd() * 12) * u, flipX: 8,
          floorY: bottom - mH * grow * (0.3 + rnd() * 0.5), bounce: 0.25, onBounce: (p) => { p.life = Math.min(p.life, p.t + 0.25); } });
      });
      every(api, 'ting', 400, 0, 2400, () => api.play('coin', { max: 2 }));
      rate(api, 'glint', 8, 800, 3600, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_sparkle', x: cx + (rnd() - 0.5) * mW * 0.8, y: bottom - rnd() * mH * grow * 0.8, life: 0.5, size: 26 * u, grow: 0.2, additive: true }); });
    },
  },

  caballero_espada: {
    sprites: [`${CE}celebration_caballero_espada.webp`], uses: ['fx_sparkle', 'fx_star'], icon: { src: `${CE}celebration_caballero_espada.webp`, emoji: '⚔️' },
    frame(api) {
      const { g, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      // Rayos girando al fondo.
      const ra = phase(t, 0, 600) * (1 - phase(t, 3000, 3500));
      g.save(); g.translate(cx, cy); g.rotate(t / 3000); g.globalAlpha = 0.28 * ra;
      for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillStyle = i % 2 ? '#fff59d' : '#ffe082'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-S * 0.25, -S * 2.6); g.lineTo(S * 0.25, -S * 2.6); g.closePath(); g.fill(); }
      g.restore();
      drawAvatar(api);
      const kh = S * 1.5; const kx = cx + S * 1.15; const base = cy + S * 0.75;
      const up = ease.outBack(phase(t, 100, 1000));
      const ky = base + (1 - up) * S * 1.6;
      g.save(); g.globalAlpha = phase(t, 100, 300);
      drawSprite(g, `${CE}celebration_caballero_espada.webp`, kx, ky, { h: kh, anchorY: 1, emoji: '🛡️' });
      g.restore();
      const tipX = kx + kh * 0.27; const tipY = ky - kh * 0.96;
      // Haz de luz vertical sobre la espada (400 ms) y anillo de estrellas.
      const beam = phase(t, 1000, 1400) * (1 - phase(t, 1700, 2200));
      if (beam > 0) {
        const gr = g.createLinearGradient(0, 0, 0, tipY);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,253,231,0.95)');
        g.save(); g.globalAlpha = beam; g.fillStyle = gr; g.fillRect(tipX - S * 0.12, 0, S * 0.24, tipY); g.restore();
      }
      if (t >= 1400 && !api.state.ring) {
        api.state.ring = 1; api.play('levelUp');
        for (let i = 0; i < api.n(18); i++) { const a = (i / 18) * 6.28; ps.add({ fx: 'fx_star', x: tipX, y: tipY, vx: Math.cos(a) * 160 * u, vy: Math.sin(a) * 160 * u, drag: 2.2, life: 1.0, size: 20 * u, vr: 3 }); }
      }
      rate(api, 'spk', 10, 1400, 3200, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_sparkle', x: tipX + (rnd() - 0.5) * S * 0.5, y: tipY + (rnd() - 0.5) * S * 0.5, life: 0.5, size: 26 * u, grow: 0.2, additive: true }); });
    },
  },

  fenix: {
    sprites: [`${CE}celebration_fenix_vuelo.webp`], uses: ['fx_golden_flame', 'fx_ember', 'fx_feather'], icon: { src: `${CE}celebration_fenix_vuelo.webp`, emoji: '🔥' },
    frame(api) {
      const { g, w, h, t, u, rnd, ps } = api; const { S } = scene(api);
      drawAvatar(api);
      const k = phase(t, 200, 3200);
      if (k <= 0 || k >= 1) { if (k >= 1 && !api.state.glow) { api.state.glow = 1; api.flash('#ffd54f', 0.35, 200); } return; }
      const x = lerp(-S * 1.5, w + S * 1.5, k); const y = lerp(h * 0.95, h * 0.05, k) + Math.sin(k * Math.PI * 3) * S * 0.35;
      const sc = 1 + Math.sin(k * Math.PI) * 0.15;
      rate(api, 'fl', 40, 200, 3200, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_golden_flame', x: x - S * 0.7 * sc, y: y + S * 0.12, vx: -30 * u, vy: 20 * u, life: 0.8, size: (26 + rnd() * 14) * u, grow: 0.1, additive: true }); });
      rate(api, 'fe', 4, 200, 3200, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_feather', x, y, vy: 40 * u, ay: 10 * u, life: 2.2, size: (22 + rnd() * 8) * u, sway: { amp: 24 * u, freq: 2 }, vr: (rnd() - 0.5) * 2 }); });
      drawSprite(g, `${CE}celebration_fenix_vuelo.webp`, x, y, { w: S * 2.2 * sc, rot: -0.35, emoji: '🐦' });
    },
  },

  cofre_gigante: {
    sprites: [`${CE}celebration_cofre_cerrado.webp`, `${CE}celebration_cofre_abierto.webp`], uses: ['fx_coin', 'fx_gem', 'fx_star', 'fx_smoke'], icon: { src: `${CE}celebration_cofre_abierto.webp`, emoji: '🎁' },
    frame(api) {
      const { g, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      drawAvatar(api);
      const floor = cy + S * 1.25; const size = S * 1.15;
      const fall = ease.inCubic(phase(t, 0, 700));
      const y = lerp(-size, floor, fall);
      // Sombra que crece.
      g.save(); g.globalAlpha = 0.35 * fall; g.fillStyle = '#000'; g.beginPath(); g.ellipse(cx, floor, size * 0.45 * fall, size * 0.1 * fall, 0, 0, 7); g.fill(); g.restore();
      let sy = 1; let rot = 0;
      if (t >= 700 && t < 950) sy = 1 - 0.2 * Math.sin(phase(t, 700, 950) * Math.PI);
      if (t >= 700 && !api.state.land) { api.state.land = 1; api.shake(3, 150); api.play('hit'); for (let i = 0; i < api.n(10); i++) ps.add({ fx: 'fx_smoke', x: cx + (rnd() - 0.5) * size, y: floor, vx: (rnd() - 0.5) * 120 * u, vy: -20 * u, drag: 2, life: 0.8, size: 40 * u, grow: 2, alpha: 0.6 }); }
      if (t >= 1000 && t < 1900) rot = Math.sin(((t - 1000) / 300) * Math.PI * 2) * 0.07 * (Math.floor((t - 1000) / 300) % 1 === 0 ? 1 : 1);
      const open = t >= 1900;
      if (open && !api.state.open) {
        api.state.open = 1; api.flash('#fff8e1', 0.5, 150); api.play('chestOpen');
        const mk = (fx, n, sz) => { for (let i = 0; i < api.n(n); i++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 1.6; const sp = (320 + rnd() * 260) * u; ps.add({ fx, x: cx, y: floor - size * 0.55, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: 650 * u, vr: (rnd() - 0.5) * 6, life: 1.9, size: sz * u * (0.8 + rnd() * 0.5), flipX: fx === 'fx_coin' ? 8 : 0, floorY: floor + (rnd() - 0.3) * S * 0.4, bounce: 0.3, fadeOut: 0.35 }); } };
        mk('fx_coin', 50, 24); mk('fx_gem', 20, 26); mk('fx_star', 10, 26);
      }
      drawSprite(g, `${CE}celebration_cofre_${open ? 'abierto' : 'cerrado'}.webp`, cx, y, { w: size, anchorY: 0.95, sy, rot, emoji: '🎁' });
    },
  },

  ejercito_desfila: {
    // Las tropas del mazo del jugador desfilan; el dibujo fijo (miniatura) es solo para colección/tienda/revelación.
    sprites: [], uses: [], icon: { src: `${CE}celebration_ejercito_desfile.webp`, emoji: '🥁' },
    frame(api) {
      const { g, w, t, u } = api; const { cx, cy, S } = scene(api);
      drawAvatar(api);
      const troops = (api.opts.deckSprites || []).slice(0, 8);
      const list = troops.length ? troops : ['⚔️', '🏹', '🐉', '🧙', '🛡️', '🤖', '🧚', '🐻'].map((emoji) => ({ emoji }));
      const gap = S * 0.85; const total = list.length * gap;
      const speed = (w + total + S * 2) / 4.6;   // cruzan en ~4,6 s de coreografía
      const y = cy + S * 1.15;
      const head = -S + (t / 1000) * speed;
      every(api, 'drum', 1000, 300, 4600, () => api.play('hit', { max: 1 }));
      for (let i = 0; i < list.length; i++) {
        const tr = list[i];
        const x = head - i * gap;
        if (x < -S || x > w + S) continue;
        const bob = Math.floor(t / 250) % 2 ? -4 * u : 0;
        const hgt = S * (tr.spell ? 0.6 : 0.85);
        const yy = tr.spell ? y - S * 0.35 + Math.sin(t / 200 + i) * 6 * u : y + bob;
        if (i === 0) {
          // Estandarte con el color del marco equipado.
          g.save(); g.fillStyle = '#5d4037'; g.fillRect(x + S * 0.22, yy - S * 1.35, 3 * u, S * 1.1);
          g.fillStyle = api.opts.frameColor || '#3a8dff'; g.beginPath(); g.moveTo(x + S * 0.22 + 3 * u, yy - S * 1.35); g.lineTo(x + S * 0.7, yy - S * 1.2 + Math.sin(t / 150) * 4 * u); g.lineTo(x + S * 0.22 + 3 * u, yy - S * 1.0); g.closePath(); g.fill();
          g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.restore();
        }
        drawSprite(g, tr.src, x, yy, { h: hgt, anchorY: 1, emoji: tr.emoji || '⚔️' });
      }
    },
  },

  explosion_magica: {
    sprites: [`${CE}celebration_circulo_magico.webp`], uses: ['fx_star', 'fx_sparkle', 'fx_petal'], icon: { src: `${CE}celebration_circulo_magico.webp`, emoji: '✨' },
    frame(api) {
      const { g, w, h, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      const fade = 1 - phase(t, 3800, 4500);
      const fy = cy + S * 0.55;
      // Onda que recolorea el fondo (tono que cambia) — detrás de todo.
      if (t > 1200 && t < 3800) {
        const k = phase(t, 1200, 2400); const hue = (t / 10) % 360;
        g.save(); g.globalAlpha = 0.22 * (1 - phase(t, 3000, 3800)); g.fillStyle = `hsl(${hue},90%,60%)`; g.fillRect(0, 0, w, h); g.restore();
        if (k < 1) { g.save(); g.globalAlpha = 1 - k; g.strokeStyle = `hsl(${hue},100%,75%)`; g.lineWidth = 8 * u; g.beginPath(); g.ellipse(cx, fy, S * 4 * k, S * 1.6 * k, 0, 0, 7); g.stroke(); g.restore(); }
      }
      // Círculo mágico bajo el avatar: se dibuja (0 → 360° en 800 ms) y gira lento.
      const reveal = phase(t, 0, 800);
      g.save(); g.translate(cx, fy); g.scale(1, 0.42); g.globalAlpha = fade;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, S * 1.5, -Math.PI / 2, -Math.PI / 2 + reveal * Math.PI * 2); g.closePath(); g.clip();
      drawSprite(g, `${CE}celebration_circulo_magico.webp`, 0, 0, { w: S * 2.8, rot: t / 2000, emoji: '✨' });
      g.restore();
      drawAvatar(api);
      if (t >= 1200 && !api.state.pulse) {
        api.state.pulse = 1; api.play('magic');
        for (let i = 0; i < api.n(40); i++) { const x = cx + (rnd() - 0.5) * S * 3; ps.add({ fx: i % 3 === 0 ? 'fx_star' : 'fx_petal', x, y: fy + (rnd() - 0.5) * S * 0.4, vy: -(160 + rnd() * 200) * u, vx: (rnd() - 0.5) * 60 * u, ay: 120 * u, vr: (rnd() - 0.5) * 4, life: 1.8, size: (18 + rnd() * 12) * u, flipY: i % 3 ? 5 : 0, hue: i % 3 ? 0 : Math.round(rnd() * 300) }); }
      }
      if (t >= 3800 && !api.state.end) { api.state.end = 1; api.flash('#ffffff', 0.45, 140); }
    },
  },

  rey_dragon: {
    sprites: [`${CE}celebration_rey_dragon.webp`], uses: ['fx_ember', 'fx_star', 'fx_confetti'], icon: { src: `${CE}celebration_rey_dragon.webp`, emoji: '🐉' },
    frame(api) {
      const { g, w, t, u, rnd, ps } = api; const { cx, cy } = scene(api);
      // Escala del dragón limitada para que quepa entero sobre el avatar (sprite 3:2).
      const S = Math.min(scene(api).S, cy / 2.2);
      const src = `${CE}celebration_rey_dragon.webp`;
      // 1) Cruza al fondo de derecha a izquierda (pequeño y semitransparente).
      if (t < 1500) { const k = phase(t, 0, 1500); drawSprite(g, src, lerp(w + S * 1.5, -S * 1.5, k), cy - S * 1.4, { w: S * 2.4 * 0.6, flipX: true, alpha: 0.55, emoji: '🐉' }); }
      drawAvatar(api);
      if (t < 1500) return;
      // 2) Vuelve en primer plano y flota sobre el avatar; 3) sale hacia arriba.
      const back = ease.outCubic(phase(t, 1500, 2300));
      const exit = ease.inCubic(phase(t, 3900, 4600));
      const x = lerp(-S * 2, cx, back); const y = lerp(cy - S * 1.35, -S * 2, exit) + Math.sin(t / 190) * 6 * u;
      const rx = x + S * 0.05; const ry = y - S * 0.35;   // rey (jinete)
      rate(api, 'conf', 14, 2300, 3800, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_confetti', x: rx, y: ry, vx: (rnd() - 0.5) * 220 * u, vy: -(120 + rnd() * 120) * u, ay: 380 * u, vr: 6, life: 1.3, size: 20 * u, hue: Math.round(rnd() * 300), flipX: 7 }); });
      // Arco de aliento dorado que forma el número de trofeos ganados.
      const arc = phase(t, 2500, 3100);
      if (arc > 0 && t < 3900) {
        const tro = Number(api.opts.trophies) || 0;
        const label = tro > 0 ? `+${tro} 🏆` : '¡Victoria!';
        const mx = x + S * 0.95; const my = y - S * 0.05;
        rate(api, 'br', 60, 2500, 3100, (c) => { for (let i = 0; i < c; i++) { const a = -0.3 + rnd() * 0.8; ps.add({ fx: 'fx_ember', x: mx, y: my, vx: Math.cos(a) * 260 * u, vy: Math.sin(a) * 180 * u - 60 * u, ay: 120 * u, drag: 1.2, life: 0.9, size: 18 * u, grow: 0.3, tint: '#ffd54f', additive: true }); } });
        drawText(g, label, cx + S * 1.3, cy - S * 0.15, { size: S * 0.42 * ease.outBack(arc), color: '#ffe082', stroke: '#8d4b00', alpha: Math.min(1, arc * 2) * (1 - phase(t, 3600, 3900)) });
      }
      if (exit > 0) rate(api, 'trail', 30, 3900, 4600, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_star', x: x + (rnd() - 0.5) * S, y: y + S * 0.3, vy: 60 * u, life: 0.8, size: 18 * u, vr: 3 }); });
      drawSprite(g, src, x, y, { w: S * 2.4, emoji: '🐉' });
      if (t >= 4500 && !api.state.flash) { api.state.flash = 1; api.flash('#ffd54f', 0.4, 180); }
    },
  },

  banda_musicos: {
    sprites: [`${CE}celebration_musico_duende.webp`, `${CE}celebration_musico_caballero.webp`, `${CE}celebration_musico_golem.webp`], uses: ['fx_confetti'], icon: { src: `${CE}celebration_musico_caballero.webp`, emoji: '🎺' },
    frame(api) {
      const { g, t, u } = api; const { cx, cy, S } = scene(api);
      drawAvatar(api);
      const ids = ['duende', 'caballero', 'golem'];
      const beat = 500; const playing = t >= 1500;
      if (playing && !api.state.fan) { api.state.fan = 1; api.play('levelUp'); }
      for (let i = 0; i < 3; i++) {
        const fx = cx + (i - 1) * S * 1.05; const fy = cy + S * 1.25;
        const k = ease.outCubic(phase(t, i * 150, 1500));
        const x = lerp(-S * (1.5 + (2 - i) * 1.1), fx, k);
        const bob = (Math.floor(t / 250) + i) % 2 ? -5 * u : 0;
        let sc = 1; let rot = 0; let dx = 0;
        if (playing) {
          const bk = ((t - 1500) % beat) / beat; const bi = Math.floor((t - 1500) / beat);
          if (i === 0) sc = 1 + 0.05 * Math.max(0, 1 - bk * 4);
          if (i === 1 && bi !== api.state.tr) { api.state.tr = bi; notes(api, x + S * 0.4, fy - S * 0.75); }
          if (i === 2 && bi % 4 === 0 && bk < 0.25) { dx = Math.sin(bk * 40) * 4 * u; rot = Math.sin(bk * 40) * 0.04; if (api.state.cym !== bi) { api.state.cym = bi; api.flash('#ffffff', 0.2, 100); api.play('tap', { max: 1 }); } }
        }
        drawSprite(g, `${CE}celebration_musico_${ids[i]}.webp`, x + dx, fy + (playing ? 0 : bob), { h: S * 1.05 * sc, anchorY: 1, rot, emoji: ['🥁', '🎺', '🎶'][i] });
      }
    },
    post: drawNotes,
  },

  castillo_aparece: {
    sprites: [`${CE}celebration_castillo.webp`], uses: ['fx_spark', 'fx_star', 'fx_smoke'], icon: { src: `${CE}celebration_castillo.webp`, emoji: '🏰' },
    frame(api) {
      const { t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      if (t < 1600) rate(api, 'dust', 16, 0, 1600, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_smoke', x: cx + (rnd() - 0.5) * S * 3.2, y: cy + S * 0.9, vy: -30 * u, vx: (rnd() - 0.5) * 60 * u, life: 0.9, size: 40 * u, grow: 2, alpha: 0.45 }); });
      if (t < 1600 && !api.state.sh) { api.state.sh = 1; api.shake(2, 1400); api.play('unlock'); }
      // Fuegos artificiales detrás de las torres (la lógica de la Gran Traca).
      fireworksStep(api, { from: 2000, to: 4000, interval: 380, x0: 0.2, x1: 0.8, yMin: 0.05, yMax: 0.25, baseY: 0.55, key: 'cfw' });
    },
    post(api) {
      // El castillo y el avatar se pintan DESPUÉS de las partículas: los fuegos quedan detrás de las torres.
      const { g, t } = api; const { cx, cy, S } = scene(api);
      const cw = S * 3.6; const ch = cw * 0.75; const bottom = cy + S * 0.95;
      const k = ease.outCubic(phase(t, 0, 1600));
      g.save();
      g.beginPath(); g.rect(0, 0, api.w, bottom); g.clip();
      const skew = Math.sin(t / 260) * 0.03 * phase(t, 1600, 2000);
      drawSprite(g, `${CE}celebration_castillo.webp`, cx, bottom + ch * (1 - k), { w: cw, anchorY: 1, skewX: skew, emoji: '🏰' });
      // Ventanas encendidas: brillo amarillo que aparece.
      const lit = phase(t, 1700, 2300);
      if (lit > 0) drawSprite(g, `${CE}celebration_castillo.webp`, cx, bottom, { w: cw, anchorY: 1, skewX: skew, tint: '#ffeb3b', additive: true, alpha: 0.22 * lit * (0.85 + Math.sin(t / 180) * 0.15) });
      g.restore();
      drawAvatar(api);
    },
  },

  fantasmas_ola: {
    sprites: [`${CE}celebration_fantasma_ola.webp`], uses: ['fx_wisp'], icon: { src: `${CE}celebration_fantasma_ola.webp`, emoji: '👻' },
    frame(api) {
      const { g, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      drawAvatar(api);
      const n = 7; const span = S * 4;
      const scales = [0.5, 0.6, 0.7, 0.75, 0.7, 0.6, 0.5];
      for (let i = 0; i < n; i++) {
        const x = cx - span / 2 + (i / (n - 1)) * span; const base = cy + S * 1.3;
        let lift = 0;
        for (let pass = 0; pass < 3; pass++) {
          const st = 600 + pass * 1000 + i * 90;
          const k = phase(t, st, st + 400);
          if (k > 0 && k < 1) { lift = Math.sin(k * Math.PI) * 30 * u * (S / 120); if (!api.state[`w${i}${pass}`]) { api.state[`w${i}${pass}`] = 1; ps.add({ fx: 'fx_wisp', x, y: base - S * 0.5, vy: -60 * u, vx: (rnd() - 0.5) * 30 * u, life: 1, size: 30 * u, additive: true }); } }
        }
        const a = 0.8 * phase(t, i * 60, 400 + i * 60);
        drawSprite(g, `${CE}celebration_fantasma_ola.webp`, x, base - lift, { h: S * 1.05 * scales[i], anchorY: 1, alpha: a, rot: Math.sin(t / 300 + i) * 0.05, emoji: '👻' });
      }
    },
  },

  // ---------------- Celebraciones clásicas con personaje (2.0): un personaje del juego con 2 poses (_a/_b) junto al avatar.
  salto: {
    sprites: [`${CE}celebration_salto_a.webp`, `${CE}celebration_salto_b.webp`], uses: ['fx_star', 'fx_confetti'], icon: { src: `${CE}celebration_salto_b.webp`, emoji: '🙌' }, duration: 3600,
    frame(api) {
      // El Aprendiz del Escudo llega corriendo y salta de alegría con el avatar (saltos alternos, como un balancín).
      const { t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      const run = ease.outCubic(phase(t, 0, 650));
      const x = lerp(-S * 1.4, cx - S * 1.2, run); const base = cy + S * 0.62;
      const p = posePhase(api, 'salto', 700, 3200);
      const avJump = t > 700 && t < 3200 && p.pose === 'a' ? -Math.sin(p.k * Math.PI) * S * 0.2 : 0;
      drawAvatar(api, { dy: avJump });
      if (p.landed) { for (let i = 0; i < api.n(6); i++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 2.4; ps.add({ fx: 'fx_star', x, y: base - S * 0.05, vx: Math.cos(a) * 150 * u, vy: Math.sin(a) * 150 * u, ay: 300 * u, life: 0.8, size: 16 * u, vr: 3 }); } api.play('tap', { max: 2 }); }
      if (t >= 3200 && !api.state.end) { api.state.end = 1; confettiBurst(api, x, base - S * 1.0, 16, 1.2); api.play('reveal'); }
      const runBob = t < 700 ? -Math.abs(Math.sin(t / 80)) * S * 0.06 : 0;
      drawActor(api, 'salto', t >= 3200 ? 'b' : p.pose, x, base + runBob - p.hop * S * 0.32, S * 1.3, { alpha: phase(t, 0, 150) });
    },
  },

  fuegos: {
    sprites: [`${CE}celebration_fuegos_a.webp`, `${CE}celebration_fuegos_b.webp`], uses: ['fx_spark', 'fx_star', 'fx_ember'], icon: { src: `${CE}celebration_fuegos_b.webp`, emoji: '🎆' }, duration: 3600,
    frame(api) {
      // La Salamandra Chispa asoma junto al avatar y, a cada salto, lanza chispas mientras estallan los fuegos.
      const { t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      fireworksStep(api, { from: 300, to: 2900, interval: 380, x0: 0.12, x1: 0.88, yMin: 0.06, yMax: 0.3 });
      drawAvatar(api);
      const up = ease.outBack(phase(t, 150, 750));
      const x = cx + S * 1.2; const base = cy + S * 0.62 + (1 - up) * S * 1.2;
      const p = posePhase(api, 'fuegos', 800, 3300);
      if (p.flipped && p.pose === 'b') for (let i = 0; i < api.n(8); i++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 1.4; ps.add({ fx: i % 2 ? 'fx_spark' : 'fx_ember', x, y: base - S * 1.05, vx: Math.cos(a) * 170 * u, vy: Math.sin(a) * 170 * u, ay: 200 * u, life: 0.7, size: 16 * u, additive: true, tint: CONFETTI[i % CONFETTI.length] }); }
      drawActor(api, 'fuegos', t >= 3300 ? 'b' : p.pose, x, base - p.hop * S * 0.25, S * 1.3, { alpha: phase(t, 150, 350), emoji: '🎆' });
    },
  },

  estrellas: {
    sprites: [`${CE}celebration_estrellas_a.webp`, `${CE}celebration_estrellas_b.webp`], uses: ['fx_star', 'fx_sparkle'], icon: { src: `${CE}celebration_estrellas_b.webp`, emoji: '🌟' }, duration: 3600,
    frame(api) {
      // La Sanadora Lunar baila flotando junto al avatar mientras un corro de estrellas gira a su alrededor.
      const { g, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      const n = 8; const k = ease.outCubic(phase(t, 0, 600)) * (1 - phase(t, 3000, 3500));
      const back = []; const front = [];
      for (let i = 0; i < n; i++) { const a = t / 600 + (i / n) * Math.PI * 2; (Math.sin(a) < 0 ? back : front).push(a); }
      const star = (a) => drawSprite(g, fxSrc('fx_star'), cx + Math.cos(a) * S * 1.15 * k, cy + Math.sin(a) * S * 0.42 * k, { w: S * 0.3 * (0.8 + (Math.sin(a) + 1) * 0.2), alpha: k, rot: a, emoji: '⭐' });
      back.forEach(star);
      drawAvatar(api, { rot: Math.sin(t / 200) * 0.06 });
      front.forEach(star);
      const fly = ease.outCubic(phase(t, 0, 800));
      const x = lerp(-S * 1.2, cx - S * 1.25, fly); const base = cy + S * 0.55 - (1 - fly) * S * 0.8;
      const p = posePhase(api, 'estrellas', 800, 3300, 300);
      const float = Math.sin(t / 380) * S * 0.05;
      drawActor(api, 'estrellas', t >= 3300 ? 'b' : p.pose, x, base + float - p.hop * S * 0.15, S * 1.35, { alpha: phase(t, 0, 200), rot: Math.sin(t / 300) * 0.04, emoji: '🌟' });
      rate(api, 'sp', 9, 300, 3200, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_sparkle', x: x + (rnd() - 0.5) * S * 0.9, y: base - rnd() * S * 1.1, life: 0.5, size: 22 * u, additive: true, grow: 0.2 }); });
      if (t >= 3300 && !api.state.end) { api.state.end = 1; api.play('magic'); for (let i = 0; i < api.n(18); i++) ps.add({ fx: 'fx_star', x: cx + (rnd() - 0.5) * S * 3, y: cy - S * 1.4, vy: (60 + rnd() * 60) * u, ay: 160 * u, vr: 3, life: 1.2, size: (16 + rnd() * 10) * u }); }
    },
  },

  arcoiris: {
    sprites: [`${CE}celebration_arcoiris_a.webp`, `${CE}celebration_arcoiris_b.webp`], uses: ['fx_sparkle', 'fx_star'], icon: { src: `${CE}celebration_arcoiris_a.webp`, emoji: '🌈' }, duration: 3600,
    frame(api) {
      // Un arcoíris se dibuja sobre el avatar y el Pegaso Dorado lo recorre al galope hasta posarse a su lado.
      const { g, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      const k = ease.outCubic(phase(t, 0, 1300)); const fade = 1 - phase(t, 3000, 3500);
      const cols = ['#ff5252', '#ffab40', '#ffee58', '#69f0ae', '#40c4ff', '#7c4dff'];
      const R0 = S * 1.6; const ay = cy + S * 0.5;
      g.save(); g.globalAlpha = 0.85 * fade; g.lineCap = 'round';
      cols.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = S * 0.1; g.beginPath(); g.arc(cx, ay, R0 - i * S * 0.1, Math.PI, Math.PI + Math.PI * Math.max(0.001, k)); g.stroke(); });
      g.restore();
      drawAvatar(api, { dy: -Math.abs(Math.sin(t / 300)) * S * 0.06 });
      const landX = cx + S * 1.3; const base = cy + S * 0.62;
      let x; let y; let pose = 'a'; let h = S * 1.3;
      if (t < 1500) {
        // Galopa por encima del arco (sigue la punta del arcoíris) y baja a su sitio.
        const a = Math.PI + Math.PI * Math.min(1, k * 1.02);
        const ride = phase(t, 1200, 1500);
        x = lerp(cx + Math.cos(a) * (R0 + S * 0.1), landX, ride); y = lerp(ay + Math.sin(a) * (R0 + S * 0.1) + S * 0.35, base, ride);
        pose = Math.floor(t / 200) % 2 ? 'b' : 'a'; h = S * lerp(0.85, 1.3, ride);
        rate(api, 'trail', 22, 0, 1500, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_sparkle', x: x - S * 0.3, y: y - S * 0.3, vy: 20 * u, life: 0.6, size: 20 * u, additive: true, tint: cols[Math.floor(rnd() * cols.length)] }); });
      } else {
        const p = posePhase(api, 'arcoiris', 1500, 3300);
        if (p.landed) { for (let i = 0; i < api.n(5); i++) ps.add({ fx: 'fx_star', x: landX + (rnd() - 0.5) * S * 0.6, y: base, vx: (rnd() - 0.5) * 120 * u, vy: -(80 + rnd() * 60) * u, ay: 240 * u, life: 0.7, size: 16 * u, vr: 3 }); }
        x = landX; y = base - p.hop * S * 0.22; pose = t >= 3300 ? 'b' : p.pose;
        if (!api.state.land) { api.state.land = 1; api.play('magic'); }
      }
      // Galopa hacia la derecha (volteado) y, al posarse, mira al avatar.
      drawActor(api, 'arcoiris', pose, x, y, h, { alpha: phase(t, 0, 200), flipX: t < 1500, emoji: '🌈' });
    },
  },

  // ---------------- 2.0: escenas de las celebraciones nuevas (content/cosmetics_celebrations_2_0.json → animation.steps)
  fenix_renace: {
    sprites: [`${CE}celebration_fenix_renace_egg.webp`, `${CE}celebration_fenix_renace_bird.webp`], uses: ['fx_ember', 'fx_feather', 'fx_confetti'], icon: { src: `${CE}celebration_fenix_renace_bird.webp`, emoji: '🐦' }, duration: 4200,
    frame(api) {
      const { g, t, u, rnd, ps } = api; const { cx, cy, S, A } = scene(api);
      const eggY = cy + S * 0.98; const eggH = S * 0.75;
      if (t < 1400) {
        // Un huevo dorado cae bajo el avatar y late 3 veces.
        drawAvatar(api);
        const fall = ease.outBounce(phase(t, 0, 600));
        const beat = t > 600 ? Math.max(0, Math.sin(((t - 600) / 266) * Math.PI)) * 0.1 : 0;
        drawSprite(g, `${CE}celebration_fenix_renace_egg.webp`, cx, lerp(-eggH, eggY, fall), { h: eggH * (1 + beat), anchorY: 1, emoji: '🥚' });
        return;
      }
      if (!api.state.hatch) {
        api.state.hatch = 1; api.flash('#ff9800', 0.45, 160); api.play('explosion');
        for (let i = 0; i < api.n(30); i++) { const a = rnd() * 6.28; const sp = (120 + rnd() * 160) * u; ps.add({ fx: 'fx_ember', x: cx, y: eggY - eggH * 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 1.5, life: 0.9, size: (16 + rnd() * 10) * u, additive: true }); }
      }
      // El fénix da 2 vueltas alrededor del avatar (detrás cuando va arriba) y se posa encima con las alas abiertas.
      const k = phase(t, 1400, 3300);
      const th = Math.PI / 2 + k * Math.PI * 4;
      const rx = S * 1.5 * (1 - 0.2 * k); const ry = S * 0.55;
      const perch = ease.outCubic(phase(t, 3300, 3700));
      const ox = cx + Math.cos(th) * rx; const oy = cy + Math.sin(th) * ry;
      const x = lerp(ox, cx, perch); const y = lerp(oy, cy - A * 0.5 - S * 0.45, perch);
      const depth = perch > 0 ? 1 : (Math.sin(th) + 1) / 2;
      const dirRight = perch > 0 ? true : -Math.sin(th) >= 0;
      const wings = t >= 3700 ? 1 + 0.15 * ease.outBack(phase(t, 3700, 4000)) : 1;
      const draw = () => drawSprite(g, `${CE}celebration_fenix_renace_bird.webp`, x, y, { w: S * 1.25 * lerp(0.75, 1, depth) * wings, flipX: !dirRight, rot: perch > 0 ? 0 : Math.sin(th) * 0.12, emoji: '🐦' });
      if (depth < 0.5) draw();
      drawAvatar(api);
      if (depth >= 0.5) draw();
      rate(api, 'emb', 26, 1400, 3300, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_ember', x: x - (dirRight ? 1 : -1) * S * 0.4, y, vy: -20 * u, life: 0.8, size: (14 + rnd() * 8) * u, grow: 0.3, additive: true }); });
      rate(api, 'fe', 9, 3600, 4200, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_feather', x: cx + (rnd() - 0.5) * S * 2.4, y: cy - S * 1.6, vy: 50 * u, life: 1.8, size: (20 + rnd() * 8) * u, sway: { amp: 22 * u, freq: 2 }, vr: (rnd() - 0.5) * 2 }); });
    },
  },

  calaveritas_banda: {
    sprites: [`${CE}celebration_calaverita_musico.webp`], uses: ['fx_petal', 'fx_confetti'], icon: { src: `${CE}celebration_calaverita_musico.webp`, emoji: '🎺' }, duration: 4200,
    frame(api) {
      // 3 calaveritas (mismo sprite con distinto tono) entran bailando, tocan 4 compases y saltan cada 2 tiempos.
      const { g, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      drawAvatar(api);
      const hues = [0, 140, 260]; const beat = 400; const playing = t >= 1200 && t < 3600;
      for (let i = 0; i < 3; i++) {
        const fx = cx + (i - 1) * S * 1.05; const fy = cy + S * 1.25;
        const k = ease.outCubic(phase(t, i * 150, 1200));
        const x = lerp(-S * (1.4 + (2 - i) * 1.0), fx, k);
        let jy = 0;
        if (playing) { const bk = ((t - 1200) % (beat * 2)) / (beat * 2); jy = bk < 0.4 ? Math.sin((bk / 0.4) * Math.PI) * S * 0.2 : 0; }
        else if (t < 1200) jy = Math.abs(Math.sin(t / 110 + i)) * S * 0.06;
        drawSprite(g, `${CE}celebration_calaverita_musico.webp`, x, fy - jy, { h: S * 1.0, anchorY: 1, hue: hues[i], rot: Math.sin(t / 150 + i * 2) * 0.07, emoji: '💀' });
        if (playing) rate(api, `n${i}`, 1.4, 1200, 3600, () => notes(api, x + S * 0.3, fy - S * 0.9));
      }
      if (playing) every(api, 'beat', beat * 2, 1200, 3600, () => api.play('tap', { max: 1 }));
      if (t >= 3600 && !api.state.pet) {
        api.state.pet = 1; api.play('reveal');
        for (let i = 0; i < api.n(36); i++) ps.add({ fx: 'fx_petal', x: cx + (rnd() - 0.5) * S * 3.4, y: cy - S * 1.6 - rnd() * S, vy: (70 + rnd() * 60) * u, life: 1.8, size: (18 + rnd() * 10) * u, sway: { amp: 20 * u, freq: 3 }, vr: (rnd() - 0.5) * 3, flipY: 5 });
      }
    },
    post: drawNotes,
  },

  trono_campeones: {
    sprites: [`${CE}celebration_trono_corona.webp`], uses: ['fx_spark', 'fx_star', 'fx_confetti', 'fx_sparkle'], icon: { src: `${CE}celebration_trono_corona.webp`, emoji: '👑' }, duration: 4200,
    frame(api) {
      // Una alfombra roja se despliega bajo el avatar, baja una corona dorada y estallan fuegos y confeti.
      const { g, t, u, rnd, ps } = api; const { cx, cy, S, A } = scene(api);
      fireworksStep(api, { from: 1500, to: 3500, interval: 330, x0: 0.15, x1: 0.85, yMin: 0.06, yMax: 0.28, key: 'tfw' });
      const roll = ease.outCubic(phase(t, 0, 500));
      const top = cy + A * 0.35; const bottom = Math.min(api.h, cy + S * 1.6);
      const wTop = S * 0.7; const wBot = S * 1.6; const hh = (bottom - top) * roll;
      if (hh > 1) {
        g.save(); const cg = g.createLinearGradient(0, top, 0, top + hh); cg.addColorStop(0, '#8e0000'); cg.addColorStop(1, '#d32f2f'); g.fillStyle = cg; g.beginPath();
        g.moveTo(cx - wTop / 2, top); g.lineTo(cx + wTop / 2, top); g.lineTo(cx + lerp(wTop, wBot, roll) / 2, top + hh); g.lineTo(cx - lerp(wTop, wBot, roll) / 2, top + hh); g.closePath(); g.fill();
        g.strokeStyle = '#ffd54f'; g.lineWidth = Math.max(2, 4 * u); g.stroke(); g.restore();
      }
      drawAvatar(api);
      const cw = A * 0.95; const restY = cy - A * 0.38;
      const k = phase(t, 500, 1500);
      const y = lerp(-cw, restY, ease.outBounce(k));
      drawSprite(g, `${CE}celebration_trono_corona.webp`, cx, y, { w: cw, anchorY: 1, rot: (1 - k) * Math.sin(t / 90) * 0.12, emoji: '👑' });
      if (k >= 1 && !api.state.land) {
        api.state.land = 1; api.flash('#fff8e1', 0.45, 140); api.play('levelUp');
        for (let i = 0; i < api.n(16); i++) { const a = (i / 16) * 6.28; ps.add({ fx: 'fx_sparkle', x: cx, y: restY - cw * 0.4, vx: Math.cos(a) * 170 * u, vy: Math.sin(a) * 130 * u, drag: 2, life: 0.7, size: 22 * u, additive: true }); }
      }
      rate(api, 'conf', 18, 1500, 3500, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_confetti', x: rnd() * api.w, y: -20 * u, vy: (120 + rnd() * 80) * u, vr: (rnd() - 0.5) * 8, life: 2.2, size: (16 + rnd() * 8) * u, hue: Math.round(rnd() * 300), flipX: 7, sway: { amp: 14 * u, freq: 3 } }); });
    },
  },

  // ---------------- Celebraciones clásicas (contenido anterior a la 1.1.0, data.animation)
  jump: {
    uses: ['fx_star'], icon: { emoji: '🙌' }, duration: 2600,
    frame(api) {
      const { t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      const j = (t % 800) / 800; const jy = t < 2400 ? -Math.sin(j * Math.PI) * S * 0.45 : 0;
      const sq = j < 0.1 || j > 0.9 ? 0.92 : 1.04;
      drawAvatar(api, { dy: jy, sx: 2 - sq, sy: sq });
      every(api, 'land', 800, 800, 2400, () => { for (let i = 0; i < api.n(10); i++) { const a = -Math.PI / 2 + (rnd() - 0.5) * 2.6; ps.add({ fx: 'fx_star', x: cx, y: cy + S * 0.5, vx: Math.cos(a) * 180 * u, vy: Math.sin(a) * 180 * u, ay: 300 * u, life: 0.9, size: 18 * u, vr: 3 }); } api.play('tap', { max: 1 }); });
    },
  },
  fireworks: {
    uses: ['fx_spark', 'fx_star'], icon: { emoji: '🎆' }, duration: 3200,
    frame(api) { drawAvatar(api); fireworksStep(api, { from: 0, to: 2600, interval: 350, x0: 0.15, x1: 0.85, yMin: 0.08, yMax: 0.3 }); },
  },
  starDance: {
    uses: ['fx_star', 'fx_sparkle'], icon: { emoji: '🌟' }, duration: 3200,
    frame(api) {
      const { g, t, rnd, ps, u } = api; const { cx, cy, S } = scene(api);
      const n = 8; const k = ease.outCubic(phase(t, 0, 600)) * (1 - phase(t, 2800, 3200));
      const back = []; const front = [];
      for (let i = 0; i < n; i++) { const a = t / 600 + (i / n) * Math.PI * 2; (Math.sin(a) < 0 ? back : front).push(a); }
      const star = (a) => drawSprite(g, fxSrc('fx_star'), cx + Math.cos(a) * S * 1.2 * k, cy + Math.sin(a) * S * 0.45 * k, { w: S * 0.35 * (0.8 + (Math.sin(a) + 1) * 0.2), alpha: k, rot: a, emoji: '⭐' });
      back.forEach(star); drawAvatar(api, { rot: Math.sin(t / 200) * 0.08 }); front.forEach(star);
      rate(api, 'sp', 10, 300, 2800, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_sparkle', x: cx + (rnd() - 0.5) * S * 2.4, y: cy + (rnd() - 0.5) * S, life: 0.5, size: 24 * u, additive: true, grow: 0.2 }); });
    },
  },
  rainbow: {
    uses: ['fx_sparkle'], icon: { emoji: '🌈' }, duration: 3200,
    frame(api) {
      const { g, t } = api; const { cx, cy, S } = scene(api);
      const k = ease.outCubic(phase(t, 0, 1200)); const a = 1 - phase(t, 2700, 3200);
      const cols = ['#ff5252', '#ffab40', '#ffee58', '#69f0ae', '#40c4ff', '#7c4dff'];
      g.save(); g.globalAlpha = 0.85 * a; g.lineCap = 'round';
      cols.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = S * 0.11; g.beginPath(); g.arc(cx, cy + S * 0.5, S * (1.7 - i * 0.12), Math.PI, Math.PI + Math.PI * k); g.stroke(); });
      g.restore();
      drawAvatar(api, { dy: -Math.abs(Math.sin(t / 300)) * S * 0.08 });
    },
  },
};
// Alias de animaciones clásicas.
MODULES.spin = MODULES.starDance; MODULES.dance = MODULES.jump; MODULES.wave = MODULES.jump; MODULES.cheer = MODULES.jump; MODULES.flip = MODULES.starDance;

// ---------------------------------------------------------------- 3.0: celebraciones de Touchdown (poses A/B del contenido)
/**
 * Escena genérica de 2 poses para las celebraciones cuyo arte viene en el contenido (art[0] = _a, art[1] = _b), p. ej. las de
 * Touchdown (td_celeb_*). design/update_3_0/ART_README.md: entra en pose A (~400 ms), alterna A/B cada 400 ms (3 ciclos;
 * en cada B tiembla 2 px y salta polvo) y termina en A con confeti. Pingüinos y Duendes: un personaje repetido 4 veces con 120 ms de desfase.
 */
export function poseCelebrationModule(def) {
  const art = (def?.art || []).map((a) => a?.path).filter(Boolean);
  const a = art.find((p) => /_a\.\w+$/.test(p)); const b = art.find((p) => /_b\.\w+$/.test(p));
  if (!a || !b) return null;
  const group = /pinguinos|duendes/.test(String(def.id || '')) ? 4 : 1;
  const uses = (def.data?.uses || ['fx_confetti']).filter(Boolean);
  const dust = uses.find((u) => u !== 'fx_confetti') || 'fx_star';
  return {
    sprites: [a, b], uses: [...new Set([...uses, dust])], icon: { src: b, emoji: def.emoji || '🙌' }, duration: def.data?.durationMs || def.animation?.durationMs || 4200,
    frame(api) {
      const { g, t, u, rnd, ps } = api; const { cx, cy, S } = scene(api);
      const base = cy + S * 0.62;
      const shakeOn = group === 1 && posePhase(api, 'tdshake', 400, 2800, 400).pose === 'b';
      drawAvatar(api);
      // En pantallas estrechas el grupo (o el personaje) se acerca y encoge para quedar entero dentro del marco.
      const offs = group > 1 ? [-1.75, -1.05, 1.05, 1.75] : [-1.2];
      const h0 = group > 1 ? S * 0.75 : S * 1.3;
      const need = Math.max(...offs.map(Math.abs)) * S + h0 / 2;
      // Un solo personaje va a la izquierda del avatar: su sitio es el que queda a la izquierda del centro.
      const room = (group > 1 ? Math.min(cx, api.w - cx) : cx) - 8 * (u || 1);
      const k = need > room && need > 0 ? Math.max(0.55, room / need) : 1;
      for (let i = 0; i < group; i++) {
        const t0 = 400 + i * 120;
        const enter = ease.outCubic(phase(t, i * 120, t0));
        const h = h0 * k;
        const slotX = cx + offs[i] * S * k;
        const x = lerp(group > 1 && i >= 2 ? api.w + S : -S * 1.4, slotX, enter);
        const p = posePhase(api, `td${i}`, t0, t0 + 2400, 400);
        const pose = t >= t0 + 2400 ? 'a' : p.pose;
        if (p.flipped && p.pose === 'b') {
          for (let k = 0; k < api.n(group > 1 ? 3 : 7); k++) { const ang = -Math.PI / 2 + (rnd() - 0.5) * 2.4; ps.add({ fx: dust, x, y: base - S * 0.05, vx: Math.cos(ang) * 140 * u, vy: Math.sin(ang) * 140 * u, ay: 300 * u, life: 0.7, size: 16 * u, vr: 3 }); }
          if (i === 0) api.play('tap', { max: 2 });
        }
        const dx = shakeOn && p.pose === 'b' ? Math.sin(t / 16) * 2 * u : 0;
        g.save(); g.translate(dx, 0);
        const src = pose === 'b' ? b : a;
        drawSprite(g, src, x, base - p.hop * S * 0.22, { h, anchorY: 1, alpha: phase(t, i * 120, i * 120 + 150), flipX: group > 1 && i >= 2, emoji: loadImg(src)?.fail ? (def.emoji || '🙌') : null });
        g.restore();
      }
      if (t >= 2800 && !api.state.tdEnd) { api.state.tdEnd = 1; confettiBurst(api, cx, base - S * 1.0, 18, 1.2); api.play('reveal'); }
    },
  };
}

// ---------------------------------------------------------------- API pública
export const CELEBRATION_IDS = Object.keys(MODULES);
export function celebrationModuleFor(def) {
  if (!def) return null;
  // Primero la escena propia del id (las clásicas con personaje de la 2.0); si no, la animación de data.animation;
  // si no, las 2 poses del propio contenido (3.0: celebraciones de Touchdown).
  const m = MODULES[String(def.id || '').replace(/^celebration_/, '')] || MODULES[def.data?.animation] || poseCelebrationModule(def);
  if (!m) return null;
  return { ...m, duration: def.data?.durationMs || def.animation?.durationMs || m.duration || 4000 };
}
export function celebrationSprites(def) {
  const m = celebrationModuleFor(def);
  if (!m) return [];
  return [...(m.sprites || []), ...(m.uses || []).map(fxSrc)].filter(Boolean);
}

/**
 * Reproduce una celebración sobre `host`.
 * opts: { reduced, avatar: { src, emoji, color }, center: {x,y}, avatarSize (px), kingTower (ruta), deckSprites: [{src, emoji, spell}],
 *         frameColor, playerName, trophies, play(sound), skippable, hideEl (avatar del DOM a ocultar mientras dura), onEnd }
 */
export function playCelebration(host, defOrId, opts = {}) {
  const def = typeof defOrId === 'string' ? (opts.content?.cosmeticsById?.[defOrId] || { id: defOrId, type: 'celebration' }) : defOrId;
  const m = celebrationModuleFor(def) || MODULES.jump;
  const dur = Math.min(def?.data?.durationMs || m.duration || 4000, 5000);
  const sprites = [...celebrationSprites(def), opts.avatar?.src, opts.kingTower, ...(opts.deckSprites || []).map((d) => d.src)].filter(Boolean);
  const hideEl = opts.hideEl || null;
  if (hideEl && !opts.reduced) hideEl.classList.add('fx-hidden-by-celebration');
  const ctl = runFx(host, {
    duration: dur, reduced: opts.reduced, holdReduced: opts.holdReduced, sprites, icon: { ...m.icon, emoji: m.icon?.emoji || def?.emoji },
    init(api) { api.dur = api.opts.__dur; m.init?.(api); },
    frame: m.frame, post: m.post, opts: { ...opts, __dur: dur },
    iconAt: opts.iconAt ? opts.iconAt : opts.center ? { x: opts.center.x + (opts.avatarSize || 90) * 1.2, y: opts.center.y, size: (opts.avatarSize || 90) * 0.9 } : null, play: opts.play, skippable: opts.skippable, className: `fx-celebration ${opts.className || ''}`,
    onEnd: (r) => { hideEl?.classList.remove('fx-hidden-by-celebration'); opts.onEnd?.(r); },
  });
  ctl.api.dur = dur;
  return ctl;
}
