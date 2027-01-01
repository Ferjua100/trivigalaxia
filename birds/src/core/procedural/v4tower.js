// Respaldos PROCEDURALES 4.0: Torre del Caos y Supervivencia (agente tower-survival). Claves que NO vienen de Higgsfield.
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } }.
//   mod_lowgrav, mod_wind, mod_reinforced, mod_extra, mod_obstacles, mod_regen, mod_limited   fichas de los
//        modificadores de piso de la Torre (medallón de color con un dibujo sencillo; ningún símbolo de fuente)
//   sv_crosshair     mira de impacto de la mejora «Precisión» (Supervivencia)
//   tw_check         marca de «hito conseguido»   ·   tw_step  peldaño de la escalera de hitos
const S = 96;

function medal(ctx, c1, c2) {
  const g = ctx.createRadialGradient(S / 2, S * 0.36, 4, S / 2, S / 2, S / 2);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2 - 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#2b2d42';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2 - 11, Math.PI * 1.1, Math.PI * 1.85);
  ctx.stroke();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}
const ink = (ctx, fill = '#ffffff', w = 3) => {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = w;
  ctx.strokeStyle = '#2b2d42';
  ctx.stroke();
};
function arrow(ctx, x1, y1, x2, y2, head = 11, w = 7, color = '#ffffff') {
  const a = Math.atan2(y2 - y1, x2 - x1);
  for (const [lw, col] of [[w + 5, '#2b2d42'], [w, color]]) {
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - Math.cos(a) * head * 0.6, y2 - Math.sin(a) * head * 0.6);
    ctx.stroke();
    const k = head + (lw - w) * 0.6;
    ctx.beginPath();
    ctx.moveTo(x2 + Math.cos(a) * (lw - w) * 0.5, y2 + Math.sin(a) * (lw - w) * 0.5);
    ctx.lineTo(x2 - Math.cos(a - 0.6) * k * 1.5, y2 - Math.sin(a - 0.6) * k * 1.5);
    ctx.lineTo(x2 - Math.cos(a + 0.6) * k * 1.5, y2 - Math.sin(a + 0.6) * k * 1.5);
    ctx.closePath();
    ctx.fill();
  }
}
function bird(ctx, x, y, r, color = '#ff5a5f') {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ink(ctx, color);
  ctx.beginPath();
  ctx.moveTo(x + r * 0.75, y - r * 0.1);
  ctx.lineTo(x + r * 1.5, y + r * 0.15);
  ctx.lineTo(x + r * 0.75, y + r * 0.45);
  ctx.closePath();
  ink(ctx, '#ffc93c', 2.5);
  ctx.beginPath();
  ctx.arc(x + r * 0.3, y - r * 0.25, r * 0.28, 0, Math.PI * 2);
  ink(ctx, '#ffffff', 2);
  ctx.beginPath();
  ctx.arc(x + r * 0.38, y - r * 0.22, r * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = '#2b2d42';
  ctx.fill();
}
function gremlin(ctx, x, y, r, color = '#9ccc65') {
  ctx.beginPath();
  ctx.moveTo(x - r * 0.9, y - r * 0.5);
  ctx.lineTo(x - r * 1.5, y - r * 1.2);
  ctx.lineTo(x - r * 0.3, y - r * 0.9);
  ctx.closePath();
  ink(ctx, color, 2.5);
  ctx.beginPath();
  ctx.moveTo(x + r * 0.9, y - r * 0.5);
  ctx.lineTo(x + r * 1.5, y - r * 1.2);
  ctx.lineTo(x + r * 0.3, y - r * 0.9);
  ctx.closePath();
  ink(ctx, color, 2.5);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ink(ctx, color);
  for (const dx of [-0.38, 0.38]) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y - r * 0.12, r * 0.24, 0, Math.PI * 2);
    ink(ctx, '#ffffff', 2);
    ctx.beginPath();
    ctx.arc(x + dx * r, y - r * 0.08, r * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = '#2b2d42';
    ctx.fill();
  }
}
const tex = (draw, c1, c2) => (scene, key, U) => U.canvasTex(scene, key, S, S, (ctx) => {
  medal(ctx, c1, c2);
  draw(ctx);
});

export default {
  // pájaro con plumas flotando hacia arriba
  mod_lowgrav: tex((ctx) => {
    arrow(ctx, 26, 70, 26, 30, 8, 5, '#e1d5ff');
    arrow(ctx, 72, 76, 72, 44, 8, 5, '#e1d5ff');
    bird(ctx, 48, 46, 15);
  }, '#b39ddb', '#5e35b1'),
  // rachas de viento
  mod_wind: tex((ctx) => {
    for (const [y, x1, x2, r] of [[34, 20, 62, 8], [50, 16, 72, 9], [66, 24, 58, 7]]) {
      for (const [lw, col] of [[10, '#2b2d42'], [5, '#ffffff']]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.arc(x2, y - r, r, Math.PI / 2, -Math.PI * 0.75, true);
        ctx.stroke();
      }
    }
  }, '#80cbc4', '#00897b'),
  // bloque con remaches
  mod_reinforced: tex((ctx) => {
    ctx.beginPath();
    ctx.rect(24, 28, 48, 42);
    ink(ctx, '#cfd8dc', 4);
    ctx.beginPath();
    ctx.moveTo(24, 49);
    ctx.lineTo(72, 49);
    ctx.moveTo(48, 28);
    ctx.lineTo(48, 70);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#2b2d42';
    ctx.stroke();
    for (const [x, y] of [[30, 34], [66, 34], [30, 64], [66, 64]]) {
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#546e7a';
      ctx.fill();
    }
  }, '#b0bec5', '#455a64'),
  // tres gremlins
  mod_extra: tex((ctx) => {
    gremlin(ctx, 30, 42, 11, '#aed581');
    gremlin(ctx, 66, 42, 11, '#aed581');
    gremlin(ctx, 48, 58, 14);
  }, '#ef9a9a', '#c62828'),
  // bloque que sube y baja
  mod_obstacles: tex((ctx) => {
    ctx.beginPath();
    ctx.rect(38, 30, 20, 38);
    ink(ctx, '#bcaaa4', 4);
    arrow(ctx, 24, 52, 24, 28, 7, 5);
    arrow(ctx, 72, 44, 72, 68, 7, 5);
  }, '#ffcc80', '#ef6c00'),
  // corazón con brote
  mod_regen: tex((ctx) => {
    ctx.beginPath();
    ctx.moveTo(48, 72);
    ctx.bezierCurveTo(14, 50, 24, 22, 48, 38);
    ctx.bezierCurveTo(72, 22, 82, 50, 48, 72);
    ctx.closePath();
    ink(ctx, '#ff6f91', 4);
    ctx.beginPath();
    ctx.rect(44, 42, 8, 22);
    ctx.rect(37, 49, 22, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }, '#a5d6a7', '#2e7d32'),
  // tres pájaros, uno tachado con una barra
  mod_limited: tex((ctx) => {
    bird(ctx, 28, 50, 10);
    bird(ctx, 50, 50, 10, '#ffd54f');
    ctx.globalAlpha = 0.45;
    bird(ctx, 70, 50, 9, '#90a4ae');
    ctx.globalAlpha = 1;
    for (const [lw, col] of [[9, '#2b2d42'], [5, '#ff5a5f']]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(60, 62);
      ctx.lineTo(82, 38);
      ctx.stroke();
    }
  }, '#9fa8da', '#3949ab'),
  sv_crosshair(scene, key, U) {
    U.canvasTex(scene, key, 72, 72, (ctx) => {
      for (const [lw, col] of [[9, 'rgba(43,45,66,0.9)'], [4, '#ffe082']]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(36, 36, 20, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(36 + Math.cos(a) * 12, 36 + Math.sin(a) * 12);
          ctx.lineTo(36 + Math.cos(a) * 30, 36 + Math.sin(a) * 30);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#ff5a5f';
      ctx.beginPath();
      ctx.arc(36, 36, 5, 0, Math.PI * 2);
      ctx.fill();
    });
  },
  tw_check(scene, key, U) {
    U.canvasTex(scene, key, 48, 48, (ctx) => {
      ctx.beginPath();
      ctx.arc(24, 24, 20, 0, Math.PI * 2);
      ink(ctx, '#2ecc71', 4);
      for (const [lw, col] of [[9, '#2b2d42'], [5, '#ffffff']]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(14, 25);
        ctx.lineTo(21, 32);
        ctx.lineTo(34, 17);
        ctx.stroke();
      }
    });
  },
};
