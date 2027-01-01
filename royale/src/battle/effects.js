// Efectos visuales del combate (solo render): partículas, anillos, números flotantes, rayos, temblor de pantalla.
// Coordenadas en casillas del campo; el renderer las convierte a píxeles.

export function createEffects({ reducedMotion = false, maxParticles = 700 } = {}) {
  const parts = [];   // partículas
  const rings = [];   // anillos expansivos
  const texts = [];   // textos flotantes
  const beams = [];   // rayos / láser instantáneos
  const bubbles = []; // bocadillos (emotes)
  const flashes = []; // destellos de pantalla
  let shakeT = 0; let shakePow = 0; let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const rr = (a, b) => a + (b - a) * rnd();

  const fx = {
    reducedMotion,
    particles: parts, rings, texts, beams, bubbles, flashes,
    burst(x, y, { count = 12, colors = ['#fff59d', '#ffd54f', '#ffffff'], speed = 3, life = 0.7, size = 0.18, shape = 'star', gravity = 0, up = 0, spread = Math.PI * 2, angle = 0, drag = 2.5, glow = false } = {}) {
      if (reducedMotion) count = Math.ceil(count / 3);
      for (let i = 0; i < count && parts.length < maxParticles; i++) {
        const a = angle + (rnd() - 0.5) * spread; const sp = speed * rr(0.35, 1);
        parts.push({ x, y, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: up * rr(0.5, 1.2), g: gravity, t: 0, life: life * rr(0.6, 1.2),
          size: size * rr(0.6, 1.3), color: colors[Math.floor(rnd() * colors.length)], shape, rot: rnd() * 6.28, vr: rr(-6, 6), drag, glow });
      }
    },
    ring(x, y, { radius = 2, color = '#ffffff', life = 0.45, width = 0.12, fill = null } = {}) { rings.push({ x, y, radius, color, life, width, fill, t: 0 }); },
    text(x, y, str, { color = '#ffffff', size = 0.55, life = 0.9, rise = 1.4, stroke = '#1b1f4b', bold = true, pop = true } = {}) {
      if (texts.length > 60) texts.shift();
      texts.push({ x: x + rr(-0.25, 0.25), y, str, color, size, life, rise, stroke, bold, pop, t: 0 });
    },
    beam(fromX, fromY, toX, toY, { kind = 'lightning', life = 0.25, color = '#b3e5fc', width = 0.12 } = {}) {
      const pts = [];
      const n = kind === 'lightning' ? 7 : 1;
      for (let i = 0; i <= n; i++) {
        const t = i / n; const j = (i === 0 || i === n) ? 0 : rr(-0.35, 0.35);
        pts.push([fromX + (toX - fromX) * t + j, fromY + (toY - fromY) * t + j]);
      }
      beams.push({ pts, kind, life, color, width, t: 0 });
    },
    bubble(x, y, { emoji = '😀', text = '', life = 2.6, side = 0 } = {}) {
      for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].side === side) bubbles.splice(i, 1);
      bubbles.push({ x, y, emoji, text, life, side, t: 0 });
    },
    flash(color = '#ffffff', life = 0.25, alpha = 0.35) { if (!reducedMotion) flashes.push({ color, life, alpha, t: 0 }); },
    shake(power = 0.4, dur = 0.35) { if (reducedMotion) return; shakePow = Math.max(shakePow, power); shakeT = Math.max(shakeT, dur); },
    shakeOffset() {
      if (shakeT <= 0) return { x: 0, y: 0 };
      const k = shakePow * Math.min(1, shakeT * 4);
      return { x: rr(-1, 1) * k * 0.35, y: rr(-1, 1) * k * 0.35 };
    },
    update(dt) {
      shakeT = Math.max(0, shakeT - dt); if (shakeT === 0) shakePow = 0;
      for (const p of parts) {
        p.t += dt;
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt;
        p.vz -= p.g * dt; p.z = Math.max(0, p.z + p.vz * dt);
        p.rot += p.vr * dt;
      }
      prune(parts); for (const a of [rings, texts, beams, bubbles, flashes]) { for (const r of a) r.t += dt; prune(a); }
    },
    clear() { for (const a of [parts, rings, texts, beams, bubbles, flashes]) a.length = 0; },
  };
  function prune(arr) { let w = 0; for (let i = 0; i < arr.length; i++) if (arr[i].t < arr[i].life) arr[w++] = arr[i]; arr.length = w; }
  return fx;
}

// Dibuja los efectos. `S` = { ctx, s (px por casilla), X(x) → px, Y(y) → px }
export function drawEffects(fx, S, layer = 'all') {
  const { ctx, s } = S;
  if (layer === 'ground' || layer === 'all') {
    for (const r of fx.rings) {
      const k = r.t / r.life;
      const rad = r.radius * (0.25 + 0.75 * easeOut(k)) * s;
      ctx.globalAlpha = (1 - k) * 0.9;
      if (r.fill) { ctx.fillStyle = r.fill; ctx.beginPath(); ctx.ellipse(S.X(r.x), S.Y(r.y), rad, rad * 0.8, 0, 0, 7); ctx.fill(); }
      ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1.5, r.width * s * (1 - k * 0.5));
      ctx.beginPath(); ctx.ellipse(S.X(r.x), S.Y(r.y), rad, rad * 0.8, 0, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (layer === 'air' || layer === 'all') {
    for (const b of fx.beams) {
      const k = b.t / b.life;
      ctx.globalAlpha = 1 - k;
      for (const pass of [[b.width * 2.6 * s, b.color, 0.35], [b.width * s, '#ffffff', 1]]) {
        ctx.strokeStyle = pass[1]; ctx.lineWidth = Math.max(1, pass[0]); ctx.globalAlpha = (1 - k) * pass[2];
        ctx.beginPath(); b.pts.forEach(([x, y], i) => (i ? ctx.lineTo(S.X(x), S.Y(y)) : ctx.moveTo(S.X(x), S.Y(y)))); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const p of fx.particles) {
      const k = p.t / p.life;
      const sz = p.size * s * (1 - k * 0.5);
      ctx.globalAlpha = Math.min(1, (1 - k) * 1.5);
      const x = S.X(p.x); const y = S.Y(p.y) - p.z * s;
      ctx.fillStyle = p.color;
      if (p.shape === 'star') drawStar(ctx, x, y, sz, p.rot);
      else if (p.shape === 'rect') { ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.fillRect(-sz, -sz * 0.6, sz * 2, sz * 1.2); ctx.restore(); }
      else if (p.shape === 'smoke') { ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.arc(x, y, sz * (1 + k * 1.5), 0, 7); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(x, y, sz, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }
  if (layer === 'top' || layer === 'all') {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of fx.texts) {
      const k = t.t / t.life;
      const pop = t.pop ? (k < 0.15 ? 0.6 + (k / 0.15) * 0.6 : 1.2 - Math.min(0.2, (k - 0.15))) : 1;
      const px = Math.max(10, t.size * s * pop);
      ctx.font = `${t.bold ? 900 : 700} ${px}px 'Lilita One', 'Nunito', sans-serif`;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const x = S.X(t.x); const y = S.Y(t.y) - easeOut(k) * t.rise * s;
      ctx.lineWidth = Math.max(2, px * 0.18); ctx.strokeStyle = t.stroke; ctx.lineJoin = 'round';
      ctx.strokeText(t.str, x, y); ctx.fillStyle = t.color; ctx.fillText(t.str, x, y);
    }
    ctx.globalAlpha = 1;
    for (const b of fx.bubbles) {
      const k = b.t / b.life;
      const sc = k < 0.12 ? k / 0.12 : k > 0.85 ? (1 - k) / 0.15 : 1;
      const x = S.X(b.x); const y = S.Y(b.y);
      const fs = Math.max(14, s * 0.9);
      ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
      ctx.font = `800 ${fs * 0.5}px 'Nunito', sans-serif`;
      const tw = b.text ? ctx.measureText(b.text).width : 0;
      const w = Math.max(fs * 1.5, tw + fs * 1.4); const h = fs * 1.35;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = b.side === 0 ? '#3a8dff' : '#ff4d5e'; ctx.lineWidth = 3;
      roundRect(ctx, -w / 2, -h - 8, w, h, h / 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, -9); ctx.lineTo(0, 0); ctx.lineTo(6, -9); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `${fs * 0.75}px sans-serif`; ctx.fillStyle = '#000';
      ctx.fillText(b.emoji, b.text ? -w / 2 + fs * 0.6 : 0, -h / 2 - 8);
      if (b.text) { ctx.fillStyle = '#1b1f4b'; ctx.font = `900 ${fs * 0.48}px 'Nunito', sans-serif`; ctx.textAlign = 'left'; ctx.fillText(b.text, -w / 2 + fs * 1.05, -h / 2 - 8); }
      ctx.restore();
    }
  }
}

export function drawFlashes(fx, ctx, w, h) {
  for (const f of fx.flashes) {
    ctx.globalAlpha = f.alpha * (1 - f.t / f.life);
    ctx.fillStyle = f.color; ctx.fillRect(0, 0, w, h);
  }
  ctx.globalAlpha = 1;
}

export function drawStar(ctx, x, y, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2; const rad = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rad; const py = y + Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}
export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export const easeOut = (k) => 1 - (1 - k) * (1 - k);

// Colores por efecto de hechizo.
export const EFFECT_COLORS = {
  freeze: ['#b3e5fc', '#e1f5fe', '#4fc3f7'], ice: ['#b3e5fc', '#e1f5fe', '#4fc3f7'], burn: ['#ffab40', '#ff7043', '#ffee58'],
  fire: ['#ffab40', '#ff7043', '#ffee58'], meteor: ['#ff7043', '#ffab40', '#6d4c41'], explosion: ['#ffab40', '#ff7043', '#fff59d'],
  heal: ['#b9f6ca', '#69f0ae', '#ffffff'], stun: ['#fff59d', '#ffd54f', '#ffffff'], slow: ['#ce93d8', '#ba68c8', '#f3e5f5'],
  time: ['#ce93d8', '#7e57c2', '#ffffff'], rage: ['#ff8a80', '#ff5252', '#ffd180'], shield: ['#80deea', '#ffffff', '#26c6da'],
  knockback: ['#ffffff', '#ffe082', '#bcaaa4'], summon: ['#b388ff', '#ffffff', '#7c4dff'], shadow: ['#7e57c2', '#311b92', '#b39ddb'],
  slam: ['#bcaaa4', '#8d6e63', '#ffffff'], shockwave: ['#ffffff', '#ffe082', '#bcaaa4'], default: ['#fff59d', '#ffd54f', '#ffffff'],
};
