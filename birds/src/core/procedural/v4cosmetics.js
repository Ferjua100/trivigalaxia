// Respaldos PROCEDURALES 4.0: cosméticos 4.0 (dueño: agente cosmetics). Un archivo por agente.
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } } — solo si la clave no está en el manifest.
//
// Los cosméticos 4.0 usan únicamente arte del manifest (hat4_*, acc4_*, ex4_*, skin4_*, fx4_*) y texturas que ya
// existían (fx_flame, fx_cos_dot, fx_cos_spark, fx_cos_shard, fx_cos_rect, fx_ring, fx_flash, obj_portal_*, icon_lock,
// enemy_basic): no se ha añadido ninguna clave nueva. Si alguna imagen fx4_* faltara, estos dibujos la sustituyen
// para que estelas, impactos y auras sigan teniendo su forma (el resto cae en el respaldo genérico por prefijo).
const P = (draw, w = 96, h = 96) => (scene, key, U) => U.canvasTex(scene, key, w, h, (ctx) => draw(ctx, w, h));

function flame(c1, c2) {
  return P((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, c2);
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w / 2, 4);
    ctx.bezierCurveTo(w * 0.95, h * 0.45, w * 0.9, h * 0.95, w / 2, h - 4);
    ctx.bezierCurveTo(w * 0.1, h * 0.95, w * 0.05, h * 0.45, w / 2, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.72, w * 0.16, h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
  }, 72, 96);
}

function star(ctx, cx, cy, r, n = 5, inner = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * inner : r;
    ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

export default {
  fx4_blueflame: flame('#b3e5fc', '#1e88e5'),
  fx4_purpleflame: flame('#f3c4ff', '#8e24aa'),
  fx4_bolt: P((ctx, w, h) => {
    ctx.fillStyle = '#ffd740';
    ctx.strokeStyle = '#b26a00';
    ctx.lineWidth = 4;
    ctx.beginPath();
    [[0.62, 0.03], [0.15, 0.55], [0.45, 0.55], [0.3, 0.97], [0.88, 0.4], [0.55, 0.4], [0.8, 0.03]].forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * w, y * h));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }, 64, 96),
  fx4_rainbow: P((ctx, w, h) => {
    ['#ff5252', '#ffab40', '#ffee58', '#69f0ae', '#40c4ff', '#7c4dff'].forEach((c, i) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(w, h, w - 6 - i * 8, Math.PI, Math.PI * 1.5);
      ctx.stroke();
    });
  }),
  fx4_star: P((ctx, w, h) => {
    ctx.fillStyle = '#ffd740';
    ctx.strokeStyle = '#c98a00';
    ctx.lineWidth = 4;
    star(ctx, w / 2, h / 2, w * 0.44);
    ctx.fill();
    ctx.stroke();
  }),
  fx4_smoke: P((ctx, w, h) => {
    ctx.fillStyle = '#455a64';
    [[0.35, 0.55, 0.26], [0.6, 0.45, 0.3], [0.5, 0.7, 0.24], [0.75, 0.68, 0.18]].forEach(([x, y, r]) => {
      ctx.beginPath();
      ctx.arc(x * w, y * h, r * w, 0, Math.PI * 2);
      ctx.fill();
    });
  }),
  fx4_cosmic: P((ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, '#b388ff');
    g.addColorStop(0.7, 'rgba(64,196,255,0.6)');
    g.addColorStop(1, 'rgba(64,196,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3;
    for (let arm = 0; arm < 2; arm++) {
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.05) {
        const a = arm * Math.PI + t * 4;
        ctx[t ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * t * w * 0.42, h / 2 + Math.sin(a) * t * h * 0.42);
      }
      ctx.stroke();
    }
  }),
  fx4_bubble: P((ctx, w, h) => {
    ctx.fillStyle = 'rgba(179,229,252,0.35)';
    ctx.strokeStyle = '#e1f5fe';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(w * 0.36, h * 0.32, w * 0.1, h * 0.06, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }),
  fx4_crystal: P((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#e1bee7');
    g.addColorStop(0.5, '#80deea');
    g.addColorStop(1, '#b39ddb');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#6a4fb3';
    ctx.lineWidth = 3;
    ctx.beginPath();
    [[0.5, 0.03], [0.92, 0.5], [0.5, 0.97], [0.08, 0.5]].forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * w, y * h));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }, 64, 96),
  fx4_meteor: P((ctx, w, h) => {
    const g = ctx.createLinearGradient(w, 0, 0, h);
    g.addColorStop(0, 'rgba(255,193,7,0)');
    g.addColorStop(1, '#ff6d00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w * 0.98, h * 0.05);
    ctx.lineTo(w * 0.55, h * 0.75);
    ctx.lineTo(w * 0.2, h * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath();
    ctx.arc(w * 0.32, h * 0.68, w * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }),
  fx4_ice: P((ctx, w, h) => {
    ctx.strokeStyle = '#b3e5fc';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(w / 2 - Math.cos(a) * w * 0.44, h / 2 - Math.sin(a) * h * 0.44);
      ctx.lineTo(w / 2 + Math.cos(a) * w * 0.44, h / 2 + Math.sin(a) * h * 0.44);
      ctx.stroke();
    }
  }),
  fx4_coin: P((ctx, w, h) => {
    ctx.fillStyle = '#ffc107';
    ctx.strokeStyle = '#b26a00';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#ffe082';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.28, 0, Math.PI * 2);
    ctx.stroke();
  }),
};
