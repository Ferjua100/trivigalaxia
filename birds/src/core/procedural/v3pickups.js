// Respaldos PROCEDURALES 3.0 — archivo del agente "pickups". Mapa { 'clave_textura': (scene, key, U) => {…} }.
// Solo se ejecutan si la clave NO llegó en assets/manifest.json (el arte de Higgsfield tiene prioridad).
//   obj_map_scroll   mapa del tesoro (pergamino con ruta punteada y una X roja). El manifest no trae un
//                    dibujo de mapa válido (ver PICKUP_ART en data/pickups.js), así que este es el definitivo.
//   fx_rune          runa blanca para teñir (impacto «Runas antiguas»)
//   hat_miner        casco de explorador de cuevas con linterna (cosmético de exploración)
//   acc_medallion    medallón del Sello del Fénix (cosmético de exploración)
//   bird_phoenix     respaldo del pájaro secreto por si falta su imagen

const TAU = Math.PI * 2;

function drawMap(ctx, W, H) {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.12);
  ctx.translate(-W / 2, -H / 2);
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.9, W * 0.36, H * 0.05, 0, 0, TAU);
  ctx.fill();
  // pergamino con bordes ondulados
  const x0 = W * 0.14;
  const x1 = W * 0.86;
  const y0 = H * 0.2;
  const y1 = H * 0.8;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 1; i <= 6; i++) ctx.quadraticCurveTo(x0 + ((i - 0.5) / 6) * (x1 - x0), y0 + (i % 2 ? -7 : 7), x0 + (i / 6) * (x1 - x0), y0);
  ctx.lineTo(x1, y1);
  for (let i = 5; i >= 0; i--) ctx.quadraticCurveTo(x0 + ((i + 0.5) / 6) * (x1 - x0), y1 + (i % 2 ? 7 : -7), x0 + (i / 6) * (x1 - x0), y1);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#fbe7b5');
  g.addColorStop(0.6, '#f0cf8a');
  g.addColorStop(1, '#d9aa5c');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#6b4321';
  ctx.lineJoin = 'round';
  ctx.stroke();
  // rollos laterales
  for (const x of [x0, x1]) {
    const rg = ctx.createLinearGradient(x - 12, 0, x + 12, 0);
    rg.addColorStop(0, '#c9954a');
    rg.addColorStop(0.5, '#fff0c9');
    rg.addColorStop(1, '#b07c38');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - 12, y0 - 12, 24, y1 - y0 + 24, 12) : ctx.rect(x - 12, y0 - 12, 24, y1 - y0 + 24);
    ctx.fill();
    ctx.stroke();
  }
  // montañitas y palmera
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W * 0.24, H * 0.42);
  ctx.lineTo(W * 0.31, H * 0.31);
  ctx.lineTo(W * 0.37, H * 0.42);
  ctx.moveTo(W * 0.33, H * 0.42);
  ctx.lineTo(W * 0.4, H * 0.34);
  ctx.lineTo(W * 0.45, H * 0.42);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.28, H * 0.66, 9, 0, TAU);
  ctx.stroke();
  // ruta punteada
  ctx.setLineDash([9, 8]);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#7a4a1e';
  ctx.beginPath();
  ctx.moveTo(W * 0.3, H * 0.62);
  ctx.bezierCurveTo(W * 0.42, H * 0.72, W * 0.5, H * 0.38, W * 0.6, H * 0.5);
  ctx.quadraticCurveTo(W * 0.66, H * 0.58, W * 0.7, H * 0.44);
  ctx.stroke();
  ctx.setLineDash([]);
  // la X
  ctx.lineCap = 'round';
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#7f1010';
  const cx = W * 0.71;
  const cy = H * 0.4;
  for (const pass of [0, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 14);
    ctx.lineTo(cx + 14, cy + 14);
    ctx.moveTo(cx + 14, cy - 14);
    ctx.lineTo(cx - 14, cy + 14);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e53935';
    if (pass) break;
  }
  // brillo
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(W * 0.4, H * 0.27, W * 0.16, H * 0.025, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawRune(ctx, W, H) {
  ctx.translate(W / 2, H / 2);
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, W / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-W / 2, -H / 2, W, H);
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, W * 0.34, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath(); // una "×" rúnica con remates
  ctx.moveTo(-W * 0.17, -H * 0.17);
  ctx.lineTo(W * 0.17, H * 0.17);
  ctx.moveTo(W * 0.17, -H * 0.17);
  ctx.lineTo(-W * 0.17, H * 0.17);
  ctx.moveTo(0, -H * 0.24);
  ctx.lineTo(0, -H * 0.12);
  ctx.moveTo(0, H * 0.24);
  ctx.lineTo(0, H * 0.12);
  ctx.stroke();
}

function drawMinerHat(ctx, W, H) {
  const OUT = '#3b2414';
  ctx.lineJoin = 'round';
  // cúpula
  ctx.beginPath();
  ctx.moveTo(W * 0.14, H * 0.72);
  ctx.bezierCurveTo(W * 0.12, H * 0.1, W * 0.88, H * 0.1, W * 0.86, H * 0.72);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, H * 0.1, 0, H * 0.75);
  g.addColorStop(0, '#ffe082');
  g.addColorStop(0.55, '#ffb300');
  g.addColorStop(1, '#c77800');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // nervio central
  ctx.beginPath();
  ctx.moveTo(W * 0.46, H * 0.2);
  ctx.quadraticCurveTo(W * 0.5, H * 0.14, W * 0.54, H * 0.2);
  ctx.lineTo(W * 0.56, H * 0.7);
  ctx.lineTo(W * 0.44, H * 0.7);
  ctx.closePath();
  ctx.fillStyle = '#ff8f00';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.stroke();
  // ala
  ctx.beginPath();
  ctx.ellipse(W * 0.5, H * 0.76, W * 0.46, H * 0.13, 0, 0, TAU);
  const g2 = ctx.createLinearGradient(0, H * 0.64, 0, H * 0.9);
  g2.addColorStop(0, '#ffca28');
  g2.addColorStop(1, '#b26a00');
  ctx.fillStyle = g2;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.stroke();
  // linterna
  ctx.beginPath();
  ctx.arc(W * 0.66, H * 0.46, H * 0.17, 0, TAU);
  ctx.fillStyle = '#546e7a';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.stroke();
  const lg = ctx.createRadialGradient(W * 0.66, H * 0.46, 2, W * 0.66, H * 0.46, H * 0.13);
  lg.addColorStop(0, '#ffffff');
  lg.addColorStop(0.5, '#fff59d');
  lg.addColorStop(1, '#ffd54f');
  ctx.beginPath();
  ctx.arc(W * 0.66, H * 0.46, H * 0.115, 0, TAU);
  ctx.fillStyle = lg;
  ctx.fill();
  // brillo
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(W * 0.32, H * 0.34, W * 0.07, H * 0.1, -0.6, 0, TAU);
  ctx.fill();
}

function drawMedallion(ctx, W, H) {
  const OUT = '#3b2414';
  // cadena
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(W * 0.1, H * 0.04);
  ctx.quadraticCurveTo(W * 0.5, H * 0.5, W * 0.9, H * 0.04);
  ctx.stroke();
  ctx.strokeStyle = '#ffe082';
  ctx.lineWidth = 4;
  ctx.setLineDash([6, 7]);
  ctx.stroke();
  ctx.setLineDash([]);
  // disco
  const cx = W * 0.5;
  const cy = H * 0.6;
  const r = Math.min(W, H) * 0.34;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 2, cx, cy, r);
  g.addColorStop(0, '#b2fff0');
  g.addColorStop(0.6, '#26c6b0');
  g.addColorStop(1, '#00796b');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.76, 0, TAU);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffd54f';
  ctx.stroke();
  // la X dorada del sello
  ctx.lineWidth = r * 0.3;
  ctx.strokeStyle = '#b8860b';
  for (const pass of [0, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.36, cy - r * 0.36);
    ctx.lineTo(cx + r * 0.36, cy + r * 0.36);
    ctx.moveTo(cx + r * 0.36, cy - r * 0.36);
    ctx.lineTo(cx - r * 0.36, cy + r * 0.36);
    ctx.stroke();
    ctx.lineWidth = r * 0.18;
    ctx.strokeStyle = '#ffe082';
    if (pass) break;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.35, cy - r * 0.45, r * 0.22, r * 0.12, -0.6, 0, TAU);
  ctx.fill();
}

function drawPhoenix(ctx, S, U) {
  // cola de fuego arcoíris detrás del cuerpo
  const cols = ['#ff5252', '#ffab40', '#ffee58', '#69f0ae', '#40c4ff', '#b388ff'];
  cols.forEach((c, i) => {
    ctx.save();
    ctx.translate(S * 0.3, S * 0.6);
    ctx.rotate(-0.9 + i * 0.28);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-S * 0.22, -S * 0.08, -S * 0.3, S * 0.02);
    ctx.quadraticCurveTo(-S * 0.18, S * 0.04, 0, S * 0.08);
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#5d2a0c';
    ctx.stroke();
    ctx.restore();
  });
  U.drawBirdShape(ctx, S, '#ff7043', '#ffd54f', {});
  // cresta de llamas
  ctx.beginPath();
  ctx.moveTo(S * 0.42, S * 0.24);
  ctx.quadraticCurveTo(S * 0.4, S * 0.04, S * 0.52, S * 0.1);
  ctx.quadraticCurveTo(S * 0.54, S * 0.0, S * 0.62, S * 0.12);
  ctx.quadraticCurveTo(S * 0.6, S * 0.2, S * 0.56, S * 0.24);
  ctx.closePath();
  ctx.fillStyle = '#ffca28';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#5d2a0c';
  ctx.stroke();
}

export default {
  obj_map_scroll(scene, key, U) {
    U.canvasTex(scene, key, 192, 192, (ctx, w, h) => drawMap(ctx, w, h));
  },
  fx_rune(scene, key, U) {
    U.canvasTex(scene, key, 64, 64, (ctx, w, h) => drawRune(ctx, w, h));
  },
  hat_miner(scene, key, U) {
    U.canvasTex(scene, key, 256, 186, (ctx, w, h) => drawMinerHat(ctx, w, h));
  },
  acc_medallion(scene, key, U) {
    U.canvasTex(scene, key, 160, 180, (ctx, w, h) => drawMedallion(ctx, w, h));
  },
  bird_phoenix(scene, key, U) {
    U.canvasTex(scene, key, 160, 160, (ctx) => drawPhoenix(ctx, 160, U));
  },
};
