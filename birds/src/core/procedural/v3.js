// Respaldos PROCEDURALES 3.0 de la fundación. Mapa { clave: (scene, key, U) => {…} }.
// Solo se ejecutan si la clave no llegó en el manifest.
//   block_earth   bloque de tierra compacta (bunker/terreno de data/levels/prefabs.js)

function drawEarth(ctx, w, h, U) {
  const R = U.rng(4711);
  U.roundRect(ctx, 1, 1, w - 2, h - 2, 6);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#8d5a34');
  g.addColorStop(1, '#5d3a1f');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // piedrecitas y vetas
  for (let i = 0; i < 22; i++) {
    const x = R() * w;
    const y = R() * h;
    const r = 2 + R() * 5;
    ctx.fillStyle = R() < 0.5 ? 'rgba(60,36,18,0.55)' : 'rgba(190,150,105,0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.3, r, R() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // borde superior de hierba seca
  ctx.fillStyle = 'rgba(126,160,62,0.9)';
  ctx.fillRect(0, 0, w, Math.max(4, h * 0.12));
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#3e2412';
  U.roundRect(ctx, 1.5, 1.5, w - 3, h - 3, 6);
  ctx.stroke();
}

export default {
  block_earth(scene, key, U) {
    U.canvasTex(scene, key, 128, 64, (ctx, w, h) => drawEarth(ctx, w, h, U));
  },
};
