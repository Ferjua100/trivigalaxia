// Respaldos PROCEDURALES 3.0 — archivo del agente "events". Mapa { 'clave_textura': (scene, key, U) => {…} }.
// Solo se ejecutan si la clave NO llegó en assets/manifest.json (el arte de Higgsfield ya instalado tiene
// prioridad). U = PlaceholderFactory.utils (canvasTex, roundRect…). Claves SIEMPRE en minúsculas.
//   fx_raindrop    gota de lluvia alargada (tormenta)
//   fx_windstreak  racha de viento: trazo blanco que se afina, con un rizo al final (tormenta)
//   fx_rollcart    carro bajo de madera con ruedas (evento "la fortaleza se mueve")

export default {
  fx_raindrop(scene, key, U) {
    U.canvasTex(scene, key, 8, 40, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(200,225,255,0)');
      g.addColorStop(1, 'rgba(225,240,255,0.95)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w / 2, 2);
      ctx.lineTo(w / 2, h - 3);
      ctx.stroke();
    });
  },

  fx_windstreak(scene, key, U) {
    U.canvasTex(scene, key, 256, 64, (ctx, w, h) => {
      ctx.lineCap = 'round';
      const line = (y, x0, x1, lw, curl) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
        g.addColorStop(1, 'rgba(255,255,255,0.95)');
        ctx.strokeStyle = g;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1 - curl, y);
        if (curl) ctx.arc(x1 - curl, y - curl * 0.55, curl * 0.55, Math.PI / 2, -Math.PI * 0.75, true);
        ctx.stroke();
      };
      line(22, 6, w - 20, 6, 18);
      line(40, 50, w - 70, 4, 0);
      line(54, 20, w - 44, 5, 12);
    });
  },

  fx_rollcart(scene, key, U) {
    U.canvasTex(scene, key, 256, 44, (ctx, w, h) => {
      // tablón
      const g = ctx.createLinearGradient(0, 0, 0, 24);
      g.addColorStop(0, '#b77a3f');
      g.addColorStop(1, '#7a4a22');
      U.roundRect(ctx, 2, 2, w - 4, 22, 7);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#3e2412';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(10, 5, w - 20, 4);
      // remaches
      ctx.fillStyle = '#d7dbe0';
      for (let x = 16; x < w; x += 32) {
        ctx.beginPath();
        ctx.arc(x, 15, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // ruedas
      for (const x of [34, w / 2, w - 34]) {
        ctx.beginPath();
        ctx.arc(x, 29, 13, 0, Math.PI * 2);
        ctx.fillStyle = '#4a4f57';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#1f2226';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, 29, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#c9ced6';
        ctx.fill();
        ctx.strokeStyle = '#c9ced6';
        ctx.lineWidth = 2;
        for (let a = 0; a < 3; a++) {
          const an = (a * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(x - Math.cos(an) * 11, 29 - Math.sin(an) * 11);
          ctx.lineTo(x + Math.cos(an) * 11, 29 + Math.sin(an) * 11);
          ctx.stroke();
        }
      }
    });
  },
};
