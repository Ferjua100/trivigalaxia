// Respaldos PROCEDURALES 4.0: menú principal (agente menu). Un archivo por agente.
// Mapa { clave: (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => {…}) } } — solo si la clave no está en el manifest.
//   fx_menu_leaf    hoja verde que cae del árbol          fx_menu_petal   pétalo claro que lleva la brisa
//   fx_menu_glow    resplandor suave (halos y destellos)  fx_menu_ray     rayo de sol difuminado
//   fx_menu_shine   brillo diagonal de los botones        icon_menu_mystery  candado del botón de misterio
function leaf(ctx, w, h, a, b, vein) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.5);
  ctx.quadraticCurveTo(w * 0.4, h * 0.02, w * 0.94, h * 0.5);
  ctx.quadraticCurveTo(w * 0.4, h * 0.98, w * 0.08, h * 0.5);
  ctx.fill();
  if (vein) {
    ctx.strokeStyle = vein;
    ctx.lineWidth = Math.max(1.5, h * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h * 0.5);
    ctx.lineTo(w * 0.84, h * 0.5);
    ctx.stroke();
  }
}

export default {
  fx_menu_leaf(scene, key, U) {
    U.canvasTex(scene, key, 40, 24, (ctx) => leaf(ctx, 40, 24, '#9BE15D', '#3E9B2E', 'rgba(30, 90, 20, 0.55)'));
  },
  fx_menu_petal(scene, key, U) {
    U.canvasTex(scene, key, 28, 18, (ctx) => leaf(ctx, 28, 18, '#FFFFFF', '#FFC6DD', null));
  },
  fx_menu_glow(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      g.addColorStop(0, 'rgba(255, 255, 255, 1)');
      g.addColorStop(0.35, 'rgba(255, 250, 215, 0.55)');
      g.addColorStop(1, 'rgba(255, 245, 190, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
  },
  fx_menu_ray(scene, key, U) {
    U.canvasTex(scene, key, 128, 512, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, 'rgba(255, 250, 210, 0.9)');
      g.addColorStop(1, 'rgba(255, 250, 210, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(48, 0);
      ctx.lineTo(80, 0);
      ctx.lineTo(128, 512);
      ctx.lineTo(0, 512);
      ctx.closePath();
      ctx.fill();
    });
  },
  fx_menu_shine(scene, key, U) {
    U.canvasTex(scene, key, 96, 256, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 96, 0);
      g.addColorStop(0, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(40, 0);
      ctx.lineTo(96, 0);
      ctx.lineTo(56, 256);
      ctx.lineTo(0, 256);
      ctx.closePath();
      ctx.fill();
    });
  },
  icon_menu_mystery(scene, key, U) {
    U.canvasTex(scene, key, 160, 160, (ctx) => {
      // halo morado
      const h = ctx.createRadialGradient(80, 84, 8, 80, 84, 78);
      h.addColorStop(0, 'rgba(190, 150, 255, 0.9)');
      h.addColorStop(1, 'rgba(120, 80, 220, 0)');
      ctx.fillStyle = h;
      ctx.fillRect(0, 0, 160, 160);
      // arco del candado
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#3B2A5E';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(80, 62, 27, Math.PI, 0);
      ctx.lineTo(107, 84);
      ctx.moveTo(53, 62);
      ctx.lineTo(53, 84);
      ctx.stroke();
      ctx.strokeStyle = '#D9DEEA';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(80, 62, 27, Math.PI, 0);
      ctx.lineTo(107, 84);
      ctx.moveTo(53, 62);
      ctx.lineTo(53, 84);
      ctx.stroke();
      // cuerpo
      const rr = (x, y, w, hh, r) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + hh, r);
        ctx.arcTo(x + w, y + hh, x, y + hh, r);
        ctx.arcTo(x, y + hh, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };
      ctx.fillStyle = '#3B2A5E';
      rr(30, 74, 100, 76, 18);
      ctx.fill();
      const b = ctx.createLinearGradient(0, 80, 0, 144);
      b.addColorStop(0, '#FFD95A');
      b.addColorStop(1, '#F29F1F');
      ctx.fillStyle = b;
      rr(36, 80, 88, 64, 14);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      rr(44, 86, 72, 12, 6);
      ctx.fill();
      // cerradura
      ctx.fillStyle = '#3B2A5E';
      ctx.beginPath();
      ctx.arc(80, 108, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(75, 110, 10, 22);
    });
  },
};
